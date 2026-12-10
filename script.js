const videoElement = document.getElementById('webcam');
const canvasElement = document.getElementById('output_canvas');
const canvasCtx = canvasElement.getContext('2d');
const statusBadge = document.getElementById('status-badge');
const gestureHud = document.getElementById('gesture-hud');
const audioPlayer = document.getElementById('audio-player');
const volPercent = document.getElementById('vol-percent');
const volFill = document.getElementById('vol-fill');
const trackTitle = document.getElementById('track-title');
const lockBtn = document.getElementById('lock-btn');
const sensitivityInput = document.getElementById('sensitivity');

// قائمة مقاطع صوتية للتجربة (تعمل أونلاين)
const playlist = [
    { title: "مقطع صوتي 1 - موسيقى إلكترونية", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3" },
    { title: "مقطع صوتي 2 - إيقاع هادئ", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3" },
    { title: "مقطع صوتي 3 - لحن حديث", url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3" }
];

let currentTrackIndex = 0;
let isLocked = false;
let lastActionTime = 0;
let previousWristX = null;

// تحميل المقطع الأول وضبط الصوت على 50%
audioPlayer.src = playlist[currentTrackIndex].url;
audioPlayer.volume = 0.5;

// زر قفل وفتح التحكم باليد
lockBtn.addEventListener('click', () => {
    isLocked = !isLocked;
    if (isLocked) {
        lockBtn.innerText = "🔒 التحكم باليد: مقفل";
        lockBtn.className = "btn locked";
        statusBadge.innerText = "التحكم مقفل مؤقتاً";
        statusBadge.className = "badge locked";
        gestureHud.innerText = "التحكم متوقف";
    } else {
        lockBtn.innerText = "🔓 التحكم باليد: مفعل";
        lockBtn.className = "btn active";
        statusBadge.innerText = "الذكاء الاصطناعي نشط";
        statusBadge.className = "badge ready";
    }
});

// تحديث شريط الصوت في الواجهة
function updateVolumeUI(vol) {
    const percentage = Math.round(vol * 100);
    volPercent.innerText = '${percentage}%;'
    volFill.style.width = '${percentage}%;'
}

// تغيير المقطع الصوتي (التالي / السابق)
function changeTrack(direction) {
    currentTrackIndex = (currentTrackIndex + direction + playlist.length) % playlist.length;
    audioPlayer.src = playlist[currentTrackIndex].url;
    trackTitle.innerText = playlist[currentTrackIndex].title;
    audioPlayer.play().catch(() => {});
}

// تحليل الأصابع المرفوعة
function analyzeFingers(landmarks) {
    // رؤوس الأصابع: الإبهام 4، السبابة 8، الوسطى 12، البنصر 16، الخنصر 20
    const indexUp = landmarks[8].y < landmarks[6].y;
    const middleUp = landmarks[12].y < landmarks[10].y;
    const ringUp = landmarks[16].y < landmarks[14].y;
    const pinkyUp = landmarks[20].y < landmarks[18].y;

    // فحص الإبهام (هل هو مرفوع للأعلى مقارنة بباقي اليد)
    const thumbUp = landmarks[4].y < landmarks[3].y && landmarks[4].y < landmarks[5].y;

    const fourFingersCount = [indexUp, middleUp, ringUp, pinkyUp].filter(Boolean).length;

    // 1. إبهام للأعلى فقط (Thumbs Up) -> كتم الصوت
    if (thumbUp && fourFingersCount === 0) {
        return "THUMBS_UP";
    }
    // 2. قبضة مغلقة (0 أصابع) -> إيقاف مؤقت
    if (fourFingersCount === 0 && !thumbUp) {
        return "FIST";
    }
    // 3. إصبع السبابة فقط -> رفع الصوت
    if (indexUp && !middleUp && !ringUp && !pinkyUp) {
        return "ONE_FINGER";
    }
    // 4. إصبعان (السبابة والوسطى) -> خفض الصوت
    if (indexUp && middleUp && !ringUp && !pinkyUp) {
        return "TWO_FINGERS";
    }
    // 5. كف مفتوح (4 أو 5 أصابع) -> تشغيل
    if (fourFingersCount === 4) {
        return "OPEN_PALM";
    }

    return "UNKNOWN";
}

function onResults(results) {
    if (!isLocked) {
        statusBadge.innerText = "الذكاء الاصطناعي نشط";
        statusBadge.className = "badge ready";
    }

    canvasElement.width = videoElement.videoWidth || 640;
    canvasElement.height = videoElement.videoHeight || 480;
    canvasCtx.save();
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    canvasCtx.drawImage(results.image, 0, 0, canvasElement.width, canvasElement.height);

    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0 && !isLocked) {
        const landmarks = results.multiHandLandmarks[0];

        // رسم مفاصل اليد
        drawConnectors(canvasCtx, landmarks, HAND_CONNECTIONS, { color: '#00FF88', lineWidth: 3 });
        drawLandmarks(canvasCtx, landmarks, { color: '#FF0055', lineWidth: 2, radius: 4 });

        const now = Date.now();
        const step = parseFloat(sensitivityInput.value) * 0.008;
        const gesture = analyzeFingers(landmarks);

        // كشف التلويح السريع (Swipe) عبر حركة المعصم (النقطة 0)
        const currentWristX = landmarks[0].x;
        if (previousWristX !== null && (now - lastActionTime > 1200)) {
            const deltaX = currentWristX - previousWristX;
            if (deltaX > 0.22) {
                gestureHud.innerText = "⏮️ المقطع السابق";
                changeTrack(-1);
                lastActionTime = now;
            } else if (deltaX < -0.22) {
                gestureHud.innerText = "⏭️ المقطع التالي";
                changeTrack(1);
                lastActionTime = now;
            }
        }
        previousWristX = currentWristX;

        // تنفيذ أوامر الأصابع
        switch (gesture) {
            case "ONE_FINGER":
                gestureHud.innerText = "☝️ رفع الصوت +";
                audioPlayer.muted = false;
                audioPlayer.volume = Math.min(1, audioPlayer.volume + step);
                updateVolumeUI(audioPlayer.volume);
                break;

            case "TWO_FINGERS":
                gestureHud.innerText = "✌️ خفض الصوت -";
                audioPlayer.muted = false;
                audioPlayer.volume = Math.max(0, audioPlayer.volume - step);
                updateVolumeUI(audioPlayer.volume);
                break;

            case "OPEN_PALM":
                gestureHud.innerText = "🖐️ تشغيل (Play)";
                if (audioPlayer.paused) {
                    audioPlayer.play().catch(() => {});
                }
                break;

            case "FIST":
                gestureHud.innerText = "✊ إيقاف مؤقت (Pause)";
                if (!audioPlayer.paused) {
                    audioPlayer.pause();
                }
                break;

            case "THUMBS_UP":
                if (now - lastActionTime > 1200) {
                    audioPlayer.muted = !audioPlayer.muted;
                    gestureHud.innerText = audioPlayer.muted ? "🔇 تم كتم الصوت" : "🔊 تم إلغاء الكتم";
                    lastActionTime = now;
                }
                break;

            default:
                gestureHud.innerText = "✋ يد مكتشفة...";
                break;
        }
    } else if (!isLocked) {
        gestureHud.innerText = "بانتظار اليد أمام الكاميرا...";
        previousWristX = null;
    }

    canvasCtx.restore();
}

// تشغيل نموذج MediaPipe Hands
const hands = new Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
});

hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 1,
    minDetectionConfidence: 0.75,
    minTrackingConfidence: 0.75
});

hands.onResults(onResults);

const camera = new Camera(videoElement, {
    onFrame: async () => {
        await hands.send({ image: videoElement });
    },
    width: 640,
    height: 480
});

navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } })
    .then((stream) => {
        videoElement.srcObject = stream;
        videoElement.onloadedmetadata = () => {
            videoElement.play();
            camera.start();
        };
    })
    .catch((err) => {
        console.error("Camera error:", err);
        statusBadge.innerText = `تعذر تشغيل الكاميرا: '${err.message}'`;
    });