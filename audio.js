// 短促电子音。未创建音频上下文时，各个播放函数先把这次音效记下来，等解锁后再补播。
const PixelAudio = (function () {
  let audioCtx = null;
  // 解锁完成前积压的播放任务，成功后按顺序补播一次。
  let 待播队列 = [];
  const 待播上限 = 8;

  function 断开节点(node) {
    if (!node) return;
    try {
      node.disconnect();
    } catch (err) {
      // 已经断开时忽略。
    }
  }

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
    osc.onended = function () {
      断开节点(osc);
      断开节点(gain);
    };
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
    source.onended = function () {
      断开节点(source);
      断开节点(filter);
      断开节点(gain);
    };
    source.start();
  }

  function 立刻播放(fn) {
    try {
      fn();
    } catch (err) {
      // 单次播放失败时玩法继续。
    }
  }

  function 补播积压() {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const jobs = 待播队列;
    待播队列 = [];
    for (let i = 0; i < jobs.length; i++) 立刻播放(jobs[i]);
  }

  function 记下待播(fn) {
    if (待播队列.length >= 待播上限) 待播队列.shift();
    待播队列.push(fn);
  }

  function play(fn) {
    try {
      if (!audioCtx) {
        记下待播(fn);
        return;
      }
      if (audioCtx.state === 'suspended') {
        记下待播(fn);
        const pending = audioCtx.resume();
        if (pending && typeof pending.then === 'function') {
          pending.then(function () {
            补播积压();
          }).catch(function () {});
        }
        return;
      }
      立刻播放(fn);
    } catch (err) {}
  }

  return {
    // 首次用户手势后创建并恢复音频上下文。失败时返回 false，不抛错。
    unlock: function () {
      try {
        const root = typeof window !== 'undefined' ? window : null;
        if (!root) return false;
        const AudioCtx = root.AudioContext || root.webkitAudioContext;
        if (!AudioCtx) return false;
        if (!audioCtx) audioCtx = new AudioCtx();
        if (audioCtx.state === 'running') {
          补播积压();
          return true;
        }
        if (audioCtx.state === 'suspended') {
          const pending = audioCtx.resume();
          if (pending && typeof pending.then === 'function') {
            return pending.then(function () {
              const ok = !!(audioCtx && audioCtx.state === 'running');
              if (ok) 补播积压();
              else 待播队列 = [];
              return ok;
            }, function () {
              待播队列 = [];
              return false;
            });
          }
        }
        const running = audioCtx.state === 'running';
        if (running) 补播积压();
        return running;
      } catch (err) {
        audioCtx = null;
        待播队列 = [];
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

    // 踩踏：比落地更短、音调更高，和受伤下滑音区分开。
    stomp: function () {
      play(function () {
        const now = audioCtx.currentTime;
        noise(0.05, 0.045);
        tone(520, now, 0.08, 'square', 0.05, 180);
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
