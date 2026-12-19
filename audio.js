// 短促电子音。未创建音频上下文时，各个播放函数直接返回。
const PixelAudio = (function () {
  let audioCtx = null;

  function tone(freq, when, duration, type, volume, freqTo) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    if (freqTo && freqTo > 0) {
      osc.frequency.exponentialRampToValueAtTime(freqTo, when + duration);
    }
    gain.gain.setValueAtTime(volume, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(when);
    osc.stop(when + duration + 0.02);
  }

  function noise(duration, volume) {
    const rate = audioCtx.sampleRate;
    const length = Math.max(1, Math.floor(rate * duration));
    const buffer = audioCtx.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const source = audioCtx.createBufferSource();
    const filter = audioCtx.createBiquadFilter();
    const gain = audioCtx.createGain();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    gain.gain.value = volume;
    source.buffer = buffer;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    source.start();
  }

  function play(fn) {
    if (!audioCtx) return;
    try {
      if (audioCtx.state === 'suspended') {
        const pending = audioCtx.resume();
        if (pending && typeof pending.then === 'function') {
          pending.then(function () {
            try {
              fn();
            } catch (err) {}
          }).catch(function () {});
          return;
        }
      }
      fn();
    } catch (err) {}
  }

  return {
    // 首次用户手势后创建并恢复音频上下文。
    unlock: function () {
      try {
        const root = typeof window !== 'undefined' ? window : null;
        if (!root) return false;
        const AudioCtx = root.AudioContext || root.webkitAudioContext;
        if (!AudioCtx) return false;
        if (!audioCtx) audioCtx = new AudioCtx();
        if (audioCtx.state === 'running') return true;
        if (audioCtx.state === 'suspended') {
          const pending = audioCtx.resume();
          if (pending && typeof pending.then === 'function') {
            return pending.then(function () {
              return !!(audioCtx && audioCtx.state === 'running');
            }, function () {
              return false;
            });
          }
        }
        return audioCtx.state === 'running';
      } catch (err) {
        audioCtx = null;
        return false;
      }
    },

    // 跳跃：短促上行方波。
    jump: function () {
      play(function () {
        tone(240, audioCtx.currentTime, 0.1, 'square', 0.05, 680);
      });
    },

    // 落地：很短的噪声，再叠一点低方波。
    land: function () {
      play(function () {
        const now = audioCtx.currentTime;
        noise(0.07, 0.04);
        tone(150, now, 0.06, 'square', 0.035, 70);
      });
    },

    // 受伤：下滑低音。
    hurt: function () {
      play(function () {
        tone(180, audioCtx.currentTime, 0.24, 'square', 0.05, 55);
      });
    },

    // 胜利：三个上行音。
    win: function () {
      play(function () {
        const now = audioCtx.currentTime;
        const notes = [392, 523, 659];
        for (let i = 0; i < notes.length; i++) {
          tone(notes[i], now + i * 0.12, 0.14, 'square', 0.045, null);
        }
      });
    },

    // 撞头：短促高音。
    bump: function () {
      play(function () {
        tone(960, audioCtx.currentTime, 0.045, 'square', 0.04, null);
      });
    }
  };
})();
