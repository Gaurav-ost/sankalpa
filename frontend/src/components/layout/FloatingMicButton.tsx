import { Mic } from 'lucide-react';

interface FloatingMicButtonProps {
  readonly onMicStub: () => void;
}

export function FloatingMicButton({ onMicStub }: FloatingMicButtonProps) {
  return (
    <button
      type="button"
      onClick={onMicStub}
      aria-label="Voice command"
      className="fixed z-30 flex h-[48px] w-[48px] cursor-pointer items-center justify-center rounded-full bg-[var(--accent-button)] text-[var(--accent-on-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-button-hover)] md:hidden"
      style={{
        right: '16px',
        bottom: 'calc(16px + env(safe-area-inset-bottom, 0px) + 56px)',
        boxShadow: 'var(--shadow-toast)',
      }}
    >
      <Mic size={20} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}
