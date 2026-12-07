// Sign in, create account and account settings.

import { esc, ICON } from './dom.js';
import { MIN_PASSWORD } from '../core/validation.js';

export function account(ctx) {
  if (!ctx.state.online) return offline(ctx);
  if (ctx.state.user) return signedIn(ctx);
  const mode = ctx.authMode || 'signin';
  return `
  <section class="auth" aria-labelledby="v-title">
    <h1 id="v-title" tabindex="-1" class="h-view">${mode === 'signin' ? 'Sign in' : 'Create an account'}</h1>
    <p class="muted">Keep your answers, shortlist and viewing plans between visits, and report suspicious listings.</p>
    <div class="tabs" role="tablist" aria-label="Account">
      <button role="tab" id="tab-signin" aria-selected="${mode === 'signin'}" aria-controls="auth-panel" data-act="auth-mode" data-mode="signin">Sign in</button>
      <button role="tab" id="tab-signup" aria-selected="${mode === 'signup'}" aria-controls="auth-panel" data-act="auth-mode" data-mode="signup">Create account</button>
    </div>
    <div id="auth-panel" role="tabpanel" aria-labelledby="tab-${mode}">
      <form class="auth-form" data-form="${mode}" novalidate>
        ${mode === 'signup' ? `<label class="field"><span>First name <em>(optional)</em></span><input type="text" id="a-name" name="name" autocomplete="given-name" maxlength="40"></label>` : ''}
        <label class="field"><span>Email</span><input type="email" id="a-email" name="email" autocomplete="email" required aria-describedby="a-email-err" spellcheck="false" autocapitalize="off"><span class="error" id="a-email-err" hidden></span></label>
        <label class="field"><span>Password</span>
          <span class="pw-wrap"><input type="password" id="a-pw" name="password" autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}" required aria-describedby="a-pw-hint a-pw-err" maxlength="128">
          <button type="button" class="btn btn-ghost btn-sm pw-toggle" data-act="pw-toggle" aria-controls="a-pw" aria-pressed="false">Show</button></span>
          ${mode === 'signup' ? `<span class="meter" aria-hidden="true"><i data-level="0"></i></span><span class="hint" id="a-pw-hint">At least ${MIN_PASSWORD} characters. A short phrase is easier to remember. <span id="a-pw-strength"></span></span>` : '<span class="hint" id="a-pw-hint"></span>'}
          <span class="error" id="a-pw-err" hidden></span></label>
        <p class="error" id="a-form-err" role="alert" hidden></p>
        <button class="btn btn-primary" type="submit">${mode === 'signin' ? 'Sign in' : 'Create account'}</button>
      </form>
    </div>
  </section>
  ${ctx.state.data.consent ? guestData() : ''}`;
}

function offline(ctx) {
  return `
  <section class="auth" aria-labelledby="v-title">
    <h1 id="v-title" tabindex="-1" class="h-view">Accounts are offline</h1>
    <p class="muted">This copy of NestMatch is running without its server, so sign-in and shared reports are turned off. Matching still works, and your answers stay in this tab.</p>
    <p class="small muted">To use accounts, run the NestMatch server (<code>npm start</code>) and open the address it prints.</p>
  </section>
  ${ctx.state.data.consent ? guestData() : ''}`;
}

function signedIn(ctx) {
  const u = ctx.state.user;
  const d = ctx.state.data;
  return `
  <section class="auth" aria-labelledby="v-title">
    <h1 id="v-title" tabindex="-1" class="h-view">Your account</h1>
    <p class="muted">Signed in as <b>${esc(u.email)}</b>. For your security you are signed out after 30 minutes without activity.</p>
    <div class="row-actions"><a class="btn btn-primary" href="${d.done ? '#results' : '#welcome'}">${d.done ? 'My matches' : 'Start matching'}</a><button class="btn" data-act="signout">Sign out</button></div>

    <div class="acc-block">
      <h2 class="h-side">Your viewings</h2>
      <div id="my-viewings"><p class="small muted">Loading…</p></div>
    </div>

    <div class="acc-block">
      <h2 class="h-side">Your data</h2>
      <p class="small muted">Everything NestMatch stores about your search, in plain text.</p>
      <details><summary>Show my data</summary><pre class="data-pre" id="data-pre"></pre></details>
    </div>

    <div class="acc-block">
      <h2 class="h-side">Your feedback</h2>
      <div id="fb-mine"><p class="small muted">Loading…</p></div>
    </div>

    <div class="acc-block danger-zone">
      <h2 class="h-side">Delete account</h2>
      <p class="small muted">Deletes your account, saved answers, shortlist and reports from NestMatch. Feedback you sent stays, without your name. This cannot be undone.</p>
      <form class="del-form" data-form="delete" novalidate>
        <label class="field"><span>Enter your password to confirm</span><input type="password" id="del-pw" name="password" autocomplete="current-password" required aria-describedby="del-err"></label>
        <p class="error" id="del-err" role="alert" hidden></p>
        <button class="btn btn-danger" type="submit">Delete my account</button>
      </form>
    </div>
  </section>`;
}

export function feedbackList(list) {
  if (!list.length) return '<p class="small muted">No feedback yet. It appears here after you answer "Was this shortlist useful?" on your matches.</p>';
  return `<ul class="fb-list">${list.map((f) => `<li><b>${esc(f.rating)}</b> <span class="small muted">${esc(new Date(f.at).toLocaleString('en-GB'))}</span>${f.comment ? `<p>${esc(f.comment)}</p>` : ''}</li>`).join('')}</ul>`;
}

function guestData() {
  return `
  <div class="acc-block narrow-block">
    <h2 class="h-side">Your answers as a guest</h2>
    <p class="small muted">As a guest your answers are kept only in this tab until you close it.</p>
    <button class="btn btn-sm btn-danger" data-act="clear-guest">Delete my answers now</button>
  </div>`;
}
