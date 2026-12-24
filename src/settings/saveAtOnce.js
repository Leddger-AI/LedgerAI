import { toast } from '../ui';

/**
 * The save rule of every settings page: a change is saved at once, and the
 * message that says so can undo it. `show` puts a value on screen, `send` saves
 * it. When saving fails the old value comes back, so the page never lies.
 */
export async function saveAtOnce({ from, to, show, send, text }) {
  show(to);
  try {
    await send(to);
  } catch (error) {
    show(from);
    toast(error.message, { tone: 'bad' });
    return;
  }
  toast(text(to), { undo: () => saveAtOnce({ from: to, to: from, show, send, text: () => 'Changed back.' }) });
}
