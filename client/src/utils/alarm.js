// src/utils/alarm.js

let audioCtx = null;
let vibrationInterval = null;

export const startAlarmSoundAndVibration = () => {
  // Prevent multiple vibration loops from running at the same time.
  if (vibrationInterval) {
    clearInterval(vibrationInterval);
    vibrationInterval = null;
  }

  if (window._vibrationInterval) {
    clearInterval(window._vibrationInterval);
    window._vibrationInterval = null;
  }

  // 1. Start Audio Loop
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }

    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }

    const playBeep = () => {
      if (!audioCtx) return;

      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();

      oscillator.type = "square";
      oscillator.frequency.setValueAtTime(
        1000,
        audioCtx.currentTime
      );

      gainNode.gain.setValueAtTime(
        0.5,
        audioCtx.currentTime
      );

      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);

      oscillator.start();
      oscillator.stop(audioCtx.currentTime + 0.3);
    };

    playBeep();

    window._alarmInterval = setInterval(
      playBeep,
      800
    );
  } catch (err) {
    console.error(
      "Audio Context error:",
      err
    );
  }

  // 2. Start Haptic Vibration Loop
  if ("vibrate" in navigator) {
    try {
      navigator.vibrate([500, 500]);

      vibrationInterval = setInterval(() => {
        navigator.vibrate([500, 500]);
      }, 1000);

      window._vibrationInterval =
        vibrationInterval;
    } catch (err) {
      console.error(
        "Vibration error:",
        err
      );
    }
  }
};

export const stopAlarmSoundAndVibration = () => {
  // Clear all audio loops
  if (window._alarmInterval) {
    clearInterval(window._alarmInterval);
    window._alarmInterval = null;
  }

  if (
    audioCtx &&
    audioCtx.state !== "closed"
  ) {
    audioCtx.close().catch(() => {});
    audioCtx = null;
  }

  // Clear all vibration loops
  if (vibrationInterval) {
    clearInterval(vibrationInterval);
    vibrationInterval = null;
  }

  if (window._vibrationInterval) {
    clearInterval(
      window._vibrationInterval
    );
    window._vibrationInterval = null;
  }

  // AGGRESSIVE HARDWARE VIBRATION KILL
  if ("vibrate" in navigator) {
    try {
      // Forcefully clear current pattern queue
      navigator.vibrate(0);
      navigator.vibrate([]);

      setTimeout(() => {
        navigator.vibrate(0);
        navigator.vibrate([]);
      }, 30);

      setTimeout(() => {
        navigator.vibrate(0);
      }, 100);
    } catch (err) {
      console.error(
        "Failed to stop vibration:",
        err
      );
    }
  }
};