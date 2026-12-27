const says = document.querySelector('p');
const button = document.querySelector('button');
async function ask() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    says.textContent = 'The microphone is allowed. Close this page, go back to the call and press the LedgerAI button again.';
    button.hidden = true;
  } catch {
    says.textContent = 'The microphone was not allowed. Press the button and choose Allow. If Chrome does not ask, click the symbol to the left of the address and allow the microphone there.';
    button.hidden = false;
  }
}
button.onclick = ask;
ask();
