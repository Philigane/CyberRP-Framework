import { useSnapshot } from 'valtio';
import { voiceRanges, type VoiceRange } from '../../../shared/voice-range';
import { useT } from '../hooks/use-t';
import { ui } from '../store/ui';

/** One colour per step, from a whisper to a yell. */
export const voiceRangeColors: Record<VoiceRange, string> = {
  whisper: 'var(--color-dim)',
  normal: 'var(--color-cyan)',
  shout: 'var(--color-yellow)',
  yell: 'var(--color-red)',
};

/** Small microphone with four steps, only on the local player's screen. */
export function VoiceRangeHud() {
  const { voiceRange } = useSnapshot(ui);
  const t = useT();
  if (!voiceRange) return null;
  const level = voiceRanges.indexOf(voiceRange);
  const color = voiceRangeColors[voiceRange];
  return (
    <div
      role="status"
      aria-label={t('voice.label') + ' : ' + t('voice.' + voiceRange)}
      className="voice-range-hud pointer-events-none cut-sm border flex items-end gap-2 bg-panel px-2 py-1.5"
    >
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" aria-hidden>
        <rect x="9" y="3" width="6" height="11" rx="3" fill={color} fillOpacity={0.25} />
        <path d="M5 11a7 7 0 0 0 14 0" />
        <path d="M12 18v3" />
      </svg>
      <div className="flex h-6 items-end gap-0.5" aria-hidden>
        {voiceRanges.map((step, index) => (
          <span
            key={step}
            className="w-1.5"
            style={{
              height: 25 * (index + 1) + '%',
              background: index <= level ? voiceRangeColors[step] : 'var(--color-line)',
            }}
          />
        ))}
      </div>
      <span className="text-xs uppercase leading-none" style={{ color }}>{t('voice.' + voiceRange)}</span>
    </div>
  );
}
