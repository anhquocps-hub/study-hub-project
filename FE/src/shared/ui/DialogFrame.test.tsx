import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { DialogFrame, DialogFrameTitle } from './DialogFrame';
import { Modal } from './Modal';

function FrameHost() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Mở
      </button>
      {open && (
        <DialogFrame onClose={() => setOpen(false)}>
          <DialogFrameTitle>Hộp thử</DialogFrameTitle>
          <button type="button" onClick={() => setDraft(true)}>
            Nháp
          </button>
          {draft && <input aria-label="Ô nháp" data-escape-local="" onKeyDown={(e) => e.key === 'Escape' && setDraft(false)} />}
        </DialogFrame>
      )}
    </>
  );
}

function ModalHost() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Mở modal
      </button>
      {open && (
        <Modal title="Hộp modal" onClose={() => setOpen(false)}>
          nội dung
        </Modal>
      )}
    </>
  );
}

describe('DialogFrame', () => {
  it('Esc trong ô data-escape-local chỉ đóng ô đó; Esc lần nữa đóng hộp và trả focus về nút mở', async () => {
    const user = userEvent.setup();
    render(<FrameHost />);
    const opener = screen.getByRole('button', { name: 'Mở' });
    await user.click(opener);
    expect(screen.getByRole('dialog', { name: 'Hộp thử' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Nháp' }));
    await user.click(screen.getByRole('textbox', { name: 'Ô nháp' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('textbox', { name: 'Ô nháp' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(opener).toHaveFocus());
  });
});

describe('Modal', () => {
  it('đóng thì trả focus về nút đã mở (không có Dialog.Trigger)', async () => {
    const user = userEvent.setup();
    render(<ModalHost />);
    const opener = screen.getByRole('button', { name: 'Mở modal' });
    await user.click(opener);
    await user.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(opener).toHaveFocus());
  });
});
