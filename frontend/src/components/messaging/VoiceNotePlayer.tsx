'use client';

import { useEffect, useRef, useState } from 'react';
import { PauseIcon, PlayIcon } from '@heroicons/react/24/solid';

const WAVE_BARS = [
  28, 52, 74, 40, 88, 62, 34, 78, 95, 58, 42, 84, 68, 36,
  72, 90, 48, 64, 82, 38, 70, 56, 86, 44, 66, 50, 76, 32
];

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function VoiceNotePlayer({
  src,
  durationMs,
  isMine,
  isAr = false
}: {
  src: string;
  durationMs?: number | null;
  isMine: boolean;
  isAr?: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationMs ? durationMs / 1000 : 0);
  const [rate, setRate] = useState<1 | 1.5 | 2>(1);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;

    const onTime = () => setCurrentTime(el.currentTime);
    const onMeta = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setDuration(el.duration);
      }
    };
    const onEnd = () => {
      setPlaying(false);
      setCurrentTime(0);
    };

    el.addEventListener('timeupdate', onTime);
    el.addEventListener('loadedmetadata', onMeta);
    el.addEventListener('ended', onEnd);
    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('loadedmetadata', onMeta);
      el.removeEventListener('ended', onEnd);
    };
  }, []);

  function togglePlay() {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      el.playbackRate = rate;
      void el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  }

  function cycleRate() {
    const next: 1 | 1.5 | 2 = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  }

  function seekToBar(index: number) {
    const el = audioRef.current;
    if (!el || !duration) return;
    const pct = (index + 0.5) / WAVE_BARS.length;
    el.currentTime = pct * duration;
    setCurrentTime(el.currentTime);
  }

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <div
      className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 min-w-[185px] w-full max-w-[300px] ${
        isMine ? 'bg-white/12' : 'bg-slate-100/90'
      }`}
    >
      <audio ref={audioRef} src={src} preload="metadata" />
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing
          ? (isAr ? 'إيقاف الرسالة الصوتية مؤقتاً' : 'Pause voice note')
          : (isAr ? 'تشغيل الرسالة الصوتية' : 'Play voice note')}
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
          isMine
            ? 'bg-white text-[#18442e] hover:bg-emerald-50'
            : 'bg-[#18442e] text-white hover:bg-[#133825]'
        }`}
      >
        {playing ? <PauseIcon className="h-4 w-4" /> : <PlayIcon className="h-4 w-4 ms-0.5" />}
      </button>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-[2px] h-7">
          {WAVE_BARS.map((heightPct, idx) => {
            const barProgress = idx / WAVE_BARS.length;
            const filled = barProgress <= progress;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => seekToBar(idx)}
                aria-label={isAr
                    ? `الانتقال إلى ${Math.round(barProgress * 100)}% من الرسالة الصوتية`
                    : `Seek ${Math.round(barProgress * 100)}%`}
                className="flex-1 h-full flex items-center justify-center p-0 bg-transparent border-0 cursor-pointer"
              >
                <span
                  style={{ height: `${Math.max(18, heightPct)}%` }}
                  className={`block w-[2.5px] rounded-full transition-colors ${
                    filled
                      ? isMine
                        ? 'bg-white'
                        : 'bg-[#18442e]'
                      : isMine
                        ? 'bg-white/35'
                        : 'bg-slate-300'
                  }`}
                />
              </button>
            );
          })}
        </div>
        <div
          className={`flex items-center justify-between text-[10.5px] font-medium mt-0.5 ${
            isMine ? 'text-emerald-100/90' : 'text-slate-500'
          }`}
        >
          <span>{formatDuration(playing ? currentTime : duration)}</span>
          <button
            type="button"
            onClick={cycleRate}
            aria-label={isAr ? `سرعة التشغيل ${rate}x` : `Playback speed ${rate}x`}
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition ${
              isMine
                ? 'bg-white/15 text-white hover:bg-white/25'
                : 'bg-slate-200/80 text-slate-700 hover:bg-slate-300/80'
            }`}
          >
            {rate}x
          </button>
        </div>
      </div>
    </div>
  );
}
