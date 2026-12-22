// Drag a card to another column to change its stage. Phones and keyboards use each card's Move to menu.
export function attachDrag(root, onMove) {
  const offline = () => document.body.classList.contains('is-offline');
  let dragging = null;

  root.querySelectorAll('.card[data-id]').forEach((card) => {
    card.draggable = !offline();
    card.addEventListener('dragstart', (e) => {
      if (offline()) { e.preventDefault(); return; }
      dragging = card.dataset.id;
      card.classList.add('is-dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragging);
    });
    card.addEventListener('dragend', () => {
      card.classList.remove('is-dragging');
      root.querySelectorAll('.column.is-over').forEach((c) => c.classList.remove('is-over'));
      dragging = null;
    });
  });

  root.querySelectorAll('.column[data-stage]').forEach((col) => {
    col.addEventListener('dragover', (e) => {
      if (!dragging) return;
      e.preventDefault();
      col.classList.add('is-over');
    });
    col.addEventListener('dragleave', (e) => {
      if (!col.contains(e.relatedTarget)) col.classList.remove('is-over');
    });
    col.addEventListener('drop', (e) => {
      e.preventDefault();
      col.classList.remove('is-over');
      const id = e.dataTransfer.getData('text/plain') || dragging;
      const from = root.querySelector(`.card[data-id="${CSS.escape(id)}"]`)?.closest('.column')?.dataset.stage;
      if (id && from !== col.dataset.stage) onMove(id, col.dataset.stage);
    });
  });
}
