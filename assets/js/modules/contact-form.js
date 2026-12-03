import { findOne, findAll } from './dom.js';
import { makeEmailLink } from './email-links.js';

/* Contact page: checks the form, then sends it to the worker (worker/index.js), which checks it again and emails it.
   A field that needs fixing gets its message right under it; problems with sending show under the button; once sent,
   the card shows a "Message sent" panel. On the GitHub Pages preview (no data-endpoint) it only checks the fields. */

const REQUIRED = [
  ['first', 'first name'],
  ['last', 'last name'],
  ['email', 'email'],
  ['phone', 'phone number'],
];

/* What's wrong with each field, the same checks as the worker's (worker/index.js) so most problems show at once. */
function findProblems(fields) {
  const problems = {};
  for (const [name, label] of REQUIRED) {
    if (!fields[name].value.trim()) problems[name] = `Please enter your ${label}.`;
  }
  const email = fields.email.value.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.email = 'That email address looks incomplete.';
  const phone = fields.phone.value.trim();
  const digits = phone.replace(/\D/g, '').length;
  if (phone && (digits < 7 || digits > 15 || /[^\d\s()+.\-x]/i.test(phone))) {
    problems.phone = 'Please check your phone number.';
  }
  return problems;
}

export function setUpContactForm() {
  const form = findOne('#contact-request');
  if (!form) return;
  const note = findOne('#form-note');
  const button = findOne('button[type=submit]', form);
  const sentPanel = findOne('.form-sent', form);
  let sending = false;
  // Turnstile calls this when it needs the visitor to tick its box (contact.njk): give the box its room
  window.showTurnstile = () => findOne('.cf-turnstile', form)?.classList.remove('is-quiet');

  const say = (text) => {
    note.textContent = text;
  };
  /* A sending problem, with email as another way to reach Santi (a hidden-address link, see email-links.js). */
  const sayWithEmail = (text) => {
    const link = makeEmailLink('email us', '#contact-request');
    note.textContent = link ? `${text} You can also ` : text;
    if (link) note.append(link, '.');
  };

  const clearFieldError = (input) => {
    const field = input.closest('.field');
    field.classList.remove('has-error');
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
    findOne('.field-error', field)?.remove();
  };
  const showFieldError = (input, text) => {
    clearFieldError(input);
    const message = Object.assign(document.createElement('p'), {
      className: 'field-error',
      id: `${input.id}-error`,
      textContent: text,
    });
    input.closest('.field').classList.add('has-error');
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', message.id);
    input.after(message);
  };
  // a message goes away as soon as the visitor starts fixing that field
  form.addEventListener('input', (event) => {
    if (event.target.closest('.has-error')) clearFieldError(event.target);
  });

  const showSent = (firstName) => {
    form.style.minHeight = `${form.offsetHeight}px`; // the card keeps its size, so the page doesn't jump
    findOne(
      '.form-sent-text',
      sentPanel,
    ).textContent = `Thanks, ${firstName}. Your message is on its way, and we'll get back to you soon.`;
    sentPanel.hidden = false;
    form.classList.add('is-sent');
    findOne('h3', sentPanel).focus({ preventScroll: true });
  };
  findOne('.form-sent-again', sentPanel).addEventListener('click', () => {
    form.classList.remove('is-sent');
    sentPanel.hidden = true;
    form.style.minHeight = '';
    say('');
    form.elements.first.focus();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (sending) return;
    const fields = form.elements;
    findAll('[aria-invalid]', form).forEach(clearFieldError);
    say('');
    const problems = findProblems(fields);
    const problemFields = Object.keys(problems);
    if (problemFields.length) {
      for (const name of problemFields) showFieldError(fields[name], problems[name]);
      fields[problemFields[0]].focus();
      return;
    }
    const firstName = fields.first.value.trim();
    if (!form.dataset.endpoint) {
      say(`Thanks, ${firstName}. This is a design preview, so the form isn't connected yet.`);
      return;
    }
    const data = new FormData(form);
    if (!data.get('cf-turnstile-response')) {
      say('One moment: the spam check is still loading. Try again in a few seconds.');
      return;
    }

    sending = true;
    button.disabled = true;
    say('Sending…');
    let result;
    try {
      const response = await fetch(form.dataset.endpoint, { method: 'POST', body: data });
      result = await response.json();
    } catch {
      result = { ok: false, error: "Your message couldn't be sent." };
    }
    sending = false;
    button.disabled = false;
    window.turnstile?.reset(); // each check works once; get a fresh one for the next send

    if (result.ok) {
      form.reset();
      say('');
      showSent(firstName);
    } else if (result.field && fields[result.field]) {
      say('');
      showFieldError(fields[result.field], result.error);
      fields[result.field].focus();
    } else {
      sayWithEmail(result.error || "Your message couldn't be sent.");
    }
  });
}
