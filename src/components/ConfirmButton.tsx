import { useState } from 'react';

interface Props {
  label: string;
  confirmLabel: string;
  onConfirm: () => void;
}

/** A text button that asks once more before doing something that can't be undone. */
export function ConfirmButton({ label, confirmLabel, onConfirm }: Props) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button className="link" onClick={() => setConfirming(true)}>
        {label}
      </button>
    );
  }
  return (
    <>
      <button
        className="link danger"
        onClick={() => {
          setConfirming(false);
          onConfirm();
        }}
      >
        {confirmLabel}
      </button>
      <button className="link" onClick={() => setConfirming(false)}>
        Cancel
      </button>
    </>
  );
}
