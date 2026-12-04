// Entry point. If the settings file is missing, say so plainly instead of showing a blank page.
const mountPoint = document.getElementById('app');
if (window.top !== window.self) {
  // Inside another page's frame the workspace could be used to trick people into clicking. Show nothing there.
  mountPoint.textContent = '';
} else if (!window.HEME_CONFIG?.firebase) {
  mountPoint.textContent = 'This workspace is not set up yet. Please check back soon.';
} else {
  import('./app.js').catch((err) => {
    console.error(err);
    mountPoint.textContent = 'The workspace could not start. Please reload the page. If it keeps happening, tell a planner.';
  });
}
