const repo = 'https://github.com/bhbmaster/awenimals';
const link = (url, label) =>
  `<a href="${url}" rel="noopener noreferrer" target="_blank">${label}<span aria-hidden="true">↗</span></a>`;

export function credits({ overlay, close }) {
  overlay.className = 'credits';
  overlay.innerHTML = `<section class="credit-sheet" role="dialog" aria-modal="true" aria-labelledby="credit-title">
    <div class="setup-title">
      <h2 id="credit-title">Credits</h2>
      <button id="close-credits" aria-label="Close credits">×</button>
    </div>
    <div id="credit-body">
      <div class="credit-intro">
        <img alt="" draggable="false">
        <div>
          <small>Created by</small>
          <strong>bhbmaster (Kostia)</strong>
          ${link(repo, 'github.com/bhbmaster/awenimals')}
          <p>For Micky, the biggest cat with the sweetest little meow.</p>
        </div>
      </div>
      <dl>
        <dt>Game code</dt><dd>${link(repo + '/blob/main/LICENSE', 'MIT License')}</dd>
        <dt>Art &amp; 3D</dt><dd>Blender rigs and Three.js (MIT). ${link(repo + '/blob/main/art/PROMPTS.md', 'Art notes')}</dd>
        <dt>Sound</dt><dd>CC0 animal recordings by Joseph Sardin, Kerzoven, pauliuw, Zagzav12, AntumDeluge and Bidone.
          Kokoro voice clips (CC0) and original Web Audio music. ${link(repo + '/blob/main/audio/README.md', 'Audio credits')}</dd>
        <dt>Type</dt><dd>Anton, Barlow, Barlow Condensed and IBM Plex Mono under the SIL Open Font License.</dd>
        <dt>Kitty Cat</dt><dd>Inspired by Steve Ibsen’s ${link('https://www.youtube.com/watch?v=SaA_cs4WZHM', 'The Kitty Cat Dance')}</dd>
      </dl>
      <pre id="credit-notices" hidden></pre>
    </div>
    <button id="credit-toggle" aria-controls="credit-notices" aria-expanded="false">Licenses &amp; recording notes</button>
  </section>`;
  const sheet = overlay.firstElementChild;
  const body = sheet.querySelector('#credit-body');
  const notices = sheet.querySelector('#credit-notices');
  const toggle = sheet.querySelector('#credit-toggle');
  const exit = sheet.querySelector('#close-credits');
  sheet.querySelector('img').src = files.images['micky.webp'];
  // Keep the offline notices in sync with the licenses bundled by build.mjs.
  notices.textContent = document.getElementById('licenses').textContent.trim();
  let previousTop = 0;
  toggle.onclick = () => {
    const opening = notices.hidden;
    if (opening) previousTop = body.scrollTop;
    body.querySelector('.credit-intro').hidden = opening;
    body.querySelector('dl').hidden = opening;
    notices.hidden = !opening;
    body.scrollTop = opening ? 0 : previousTop;
    toggle.setAttribute('aria-expanded', String(opening));
    toggle.textContent = opening ? 'Back to credits' : 'Licenses & recording notes';
    toggle.focus({ preventScroll: true });
  };
  exit.onclick = () => {
    close();
    document.getElementById('credits')?.focus({ preventScroll: true });
  };
  // The game's menu bindings own Tab and Enter. Keep focus in the open sheet.
  function cycle(step) {
    const items = [exit, ...(notices.hidden ? body.querySelectorAll('a') : []), toggle];
    const current = items.indexOf(document.activeElement);
    items[(current + step + items.length) % items.length].focus();
  }
  sheet.onkeydown = (event) => {
    if (event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      cycle(event.shiftKey ? -1 : 1);
    }
  };
  overlay.hidden = false;
  exit.focus({ preventScroll: true });
  return {
    press(action) {
      if (['back', 'pause', 'help', 'settings'].includes(action)) return exit.click();
      if (action === 'confirm') {
        const target = document.activeElement;
        return (sheet.contains(target) ? target : exit).click();
      }
      if (['left', 'stagePrev'].includes(action)) return cycle(-1);
      if (['right', 'stageNext', 'target'].includes(action)) return cycle(1);
      if (action === 'up' || action === 'down')
        body.scrollBy(0, Math.min(200, body.clientHeight * 0.75) * (action === 'up' ? -1 : 1));
    },
  };
}
