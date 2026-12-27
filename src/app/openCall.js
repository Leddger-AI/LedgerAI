import { openWithRecorder } from './recorder.js';

const PANEL = 480; // what stays free of the call: the interview's details

/**
 * Opens a video call in its own window beside LedgerAI, where there is room. Google
 * does not let a call be shown inside another page. On a phone, and where windows are
 * blocked, the link works as usual: in the Meet app or a new tab.
 */
export function openCall(event, interview) {
  if (openWithRecorder(interview.meetingUrl)) { event.preventDefault(); return; }
  const { availWidth: width, availHeight: height, availLeft: left = 0, availTop: top = 0 } = window.screen;
  if (width < 1200 || matchMedia('(pointer: coarse)').matches || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const call = window.open(interview.meetingUrl, `call-${interview._id}`, `popup,left=${left},top=${top},width=${width - PANEL},height=${height}`);
  if (!call) return;
  try { call.opener = null; } catch { /* already Google's page */ }
  event.preventDefault();
}
