import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';

import { useFocusTrap } from '../useFocusTrap';

function FocusTrapHarness({ onClose }: { onClose: () => void }) {
  const [isOpen, setIsOpen] = useState(true);
  const dialogRef = useFocusTrap<HTMLDivElement>(
    isOpen,
    () => {
      onClose();
      setIsOpen(false);
    },
    { lockScroll: false },
  );

  if (!isOpen) return null;

  return (
    <div ref={dialogRef} role="dialog" tabIndex={-1}>
      <button type="button">First action</button>
      <button type="button">Last action</button>
    </div>
  );
}

describe('useFocusTrap', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps focus inside when tabbing backward from the dialog and restores it on Escape', async () => {
    const trigger = document.createElement('button');
    document.body.append(trigger);
    trigger.focus();

    const onClose = vi.fn();
    render(<FocusTrapHarness onClose={onClose} />);

    const dialog = screen.getByRole('dialog');
    await waitFor(() => expect(dialog).toHaveFocus());

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(screen.getByRole('button', { name: 'Last action' })).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'First action' })).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(trigger).toHaveFocus();

    trigger.remove();
  });
});
