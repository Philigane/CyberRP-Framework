import { useSnapshot } from 'valtio';
import { ui } from '../store/ui';

const CYAN = '#5ef6ff';
const handMask = (file: string, color: string) => {
  const image = 'url(./ui-icons/' + file + ')';
  return { background: color, WebkitMaskImage: image, maskImage: image, WebkitMaskSize: 'contain', maskSize: 'contain',
    WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat', WebkitMaskPosition: 'center', maskPosition: 'center' } as const;
};

/** One « key + text » prompt, drawn like the game's own interaction prompts. */
export function HelpPrompt({
  keyLabel,
  text,
}: {
  keyLabel: string;
  text: string;
}) {
  return (
    <div
      className="help-prompt flex items-center"
      style={{ color: CYAN, textShadow: `0 0 6px ${CYAN}80`, textTransform: 'none', fontFamily: '"Rajdhani", sans-serif', letterSpacing: 0 }}
    >
      <span
        className="mr-7 flex h-8 min-w-8 shrink-0 items-center justify-center rounded-[3px] border-2 px-0.5 text-2xl font-semibold leading-none"
        style={{ borderColor: CYAN, background: 'transparent' }}
      >
        {keyLabel}
      </span>
      {/* The game's icon frame: a square whose bottom left corner is cut. */}
      <span className="relative mr-3 flex aspect-square h-11 w-11 shrink-0 items-center justify-center" aria-hidden>
        <svg viewBox="0 0 44 44" className="absolute inset-0 h-full w-full">
          <polygon points="1,1 43,1 43,43 11,43 1,33" fill="#070b14f0" stroke={CYAN} strokeWidth="1" strokeLinejoin="miter" />
        </svg>
        {/* The game's own « Use » hand of the interaction prompts (common/icons/mappin_icons.inkatlas, part Use), in cyan;
            flipped upside down so it points up left as there. */}
        <span className="relative h-8 w-8" style={{ ...handMask('use-hand.png', CYAN), transform: 'scaleY(-1)' }} />
      </span>
      <span className="text-3xl font-medium">{text}</span>
    </div>
  );
}

/** Lot 9: the prompts resources show (three at most), stacked low under the game's own interaction prompt
 * (« F Open ») so they never cover it, left aligned so every prompt starts at the same edge. */
export function HelpPrompts() {
  const { helps } = useSnapshot(ui);
  if (helps.length === 0) return null;
  return (
    <div
      role="status"
      className="pointer-events-none fixed bottom-[5%] z-20 flex flex-col items-start gap-3"
      // Measured on the game's « F Open »: its key starts 59 px left of the screen centre, and it is about 0.95
      // of our natural size. Scaling from the left edge keeps every key on that same edge.
      style={{ left: 'calc(50% - 59px)', transform: 'scale(0.95)', transformOrigin: 'left bottom' }}
    >
      {helps.map((h) => (
        <HelpPrompt key={h.id} keyLabel={h.keyLabel} text={h.text} />
      ))}
    </div>
  );
}
