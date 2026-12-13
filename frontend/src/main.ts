import './style.css';
import { applyLang, getInitialLang, t, type Lang } from './i18n';

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let lang: Lang = getInitialLang();

interface CardState {
  to: string;
  from: string;
  headline: string;
  message: string;
  theme: string;
}

interface Gift {
  name: string;
  reason: string;
  price: string;
}

let currentCard: CardState | null = null;
let lastGifts: Gift[] = [];
let sharedCard: CardState | null = null;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------------------------------------------------------------------------
// Share-link encoding: card state -> URL hash, no backend storage
// ---------------------------------------------------------------------------

function encodeCardState(state: CardState): string {
  const bytes = new TextEncoder().encode(JSON.stringify(state));
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function decodeCardState(encoded: string): CardState | null {
  try {
    const padded = encoded.replaceAll('-', '+').replaceAll('_', '/');
    const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<CardState>;
    if (typeof parsed.message !== 'string' || !parsed.message) return null;
    const cap = (v: unknown, n: number) =>
      typeof v === 'string' ? v.slice(0, n) : '';
    return {
      to: cap(parsed.to, 80),
      from: cap(parsed.from, 80),
      headline: cap(parsed.headline, 120),
      message: parsed.message.slice(0, 2000),
      theme: ['classic', 'night', 'gold'].includes(parsed.theme ?? '')
        ? (parsed.theme as string)
        : 'classic',
    };
  } catch {
    return null;
  }
}

function cardFromHash(): CardState | null {
  const encoded = new URLSearchParams(location.hash.slice(1)).get('card');
  return encoded ? decodeCardState(encoded) : null;
}

function shareUrl(state: CardState): string {
  return `${location.origin}${location.pathname}#card=${encodeCardState(state)}`;
}

// ---------------------------------------------------------------------------
// Card rendering
// ---------------------------------------------------------------------------

function escapeHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderCard(state: CardState): string {
  const dear = state.to
    ? `<p class="xcard-dear">${escapeHtml(t('card.dear', lang))} ${escapeHtml(state.to)},</p>`
    : '';
  const headline = state.headline
    ? `<h3 class="xcard-headline">${escapeHtml(state.headline)}</h3>`
    : '';
  const signoff = state.from
    ? `<p class="xcard-sign">${escapeHtml(t('card.signoff', lang))} ${escapeHtml(state.from)}</p>`
    : '';
  return `
    <article class="xcard theme-${escapeHtml(state.theme)}">
      <div class="xcard-ornaments" aria-hidden="true">✦ ❄ ✦</div>
      ${headline}
      ${dear}
      <p class="xcard-message">${escapeHtml(state.message)}</p>
      ${signoff}
      <div class="xcard-ornaments" aria-hidden="true">🎄</div>
    </article>`;
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

interface GenerateResponse {
  ok: boolean;
  error?: string;
  gifts?: Gift[];
  text?: string;
  card?: { headline: string; message: string };
}

async function postGenerate(payload: Record<string, unknown>): Promise<GenerateResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);
  try {
    const res = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    return (await res.json().catch(() => ({ ok: false }))) as GenerateResponse;
  } finally {
    clearTimeout(timer);
  }
}

async function callGenerate(
  payload: Record<string, unknown>,
  onRetry?: () => void,
): Promise<GenerateResponse> {
  let data = await postGenerate(payload);
  // Free tiers contend; capacity frees up minute to minute, so retry a
  // busy response a few times with growing pauses before giving up.
  for (const pauseMs of [4000, 8000, 12000]) {
    if (data.ok || data.error !== 'busy') return data;
    onRetry?.();
    await new Promise((r) => setTimeout(r, pauseMs));
    data = await postGenerate(payload);
  }
  return data;
}

function setBusy(btn: HTMLButtonElement, busy: boolean): void {
  btn.disabled = busy;
  // Restore via the i18n key so a mid-request language switch stays correct.
  const key = btn.dataset.i18n;
  btn.textContent = busy ? t('status.loading', lang) : key ? t(key, lang) : btn.textContent;
}

function showError(el: HTMLElement, key: string | null): void {
  if (!key) {
    el.hidden = true;
    el.textContent = '';
    return;
  }
  el.textContent = t(key, lang);
  el.hidden = false;
}

// ---------------------------------------------------------------------------
// Gift Finder
// ---------------------------------------------------------------------------

function renderGifts(): void {
  const list = $('gift-list');
  const textEl = $('gift-text');
  list.innerHTML = lastGifts
    .map(
      (g, i) => `
      <article class="gift-item">
        <div class="gift-head">
          <h4>${escapeHtml(g.name)}</h4>
          ${g.price ? `<span class="gift-price">${escapeHtml(g.price)}</span>` : ''}
        </div>
        <p>${escapeHtml(g.reason)}</p>
        <button class="btn btn-small btn-secondary" type="button" data-gift-card="${i}">
          ${escapeHtml(t('gift.makeCard', lang))}
        </button>
      </article>`,
    )
    .join('');
  list.querySelectorAll<HTMLButtonElement>('[data-gift-card]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const gift = lastGifts[Number(btn.dataset.giftCard)];
      if (!gift) return;
      switchTab('card');
      $<HTMLInputElement>('card-to').value = $<HTMLInputElement>('gift-recipient').value;
      $<HTMLTextAreaElement>('card-details').value =
        lang === 'zh'
          ? `随卡送上礼物：${gift.name}`
          : `The card goes with this gift: ${gift.name}`;
      $('panel-card').scrollIntoView({ behavior: 'smooth' });
    });
  });
  textEl.hidden = true;
}

async function onGiftSubmit(ev: Event): Promise<void> {
  ev.preventDefault();
  const errorEl = $('gift-error');
  const recipient = $<HTMLInputElement>('gift-recipient').value.trim();
  if (!recipient) {
    showError(errorEl, 'gift.needRecipient');
    return;
  }
  showError(errorEl, null);
  const btn = document.querySelector<HTMLButtonElement>('#gift-form .btn')!;
  setBusy(btn, true);
  try {
    const budgetTier = $<HTMLSelectElement>('gift-budget').value;
    const budgets: Record<string, Record<string, string>> = {
      en: {
        tier1: 'under $10',
        tier2: '$10-$20',
        tier3: '$20-$50',
        tier4: '$50-$100',
        tier5: 'over $100',
      },
      zh: {
        tier1: '50元以内',
        tier2: '50-100元',
        tier3: '100-200元',
        tier4: '200-500元',
        tier5: '500元以上',
      },
    };
    const data = await callGenerate(
      {
        mode: 'gift',
        lang,
        recipient,
        relationship: $<HTMLSelectElement>('gift-relationship').value,
        budget: budgets[lang]?.[budgetTier] ?? budgetTier,
        interests: $<HTMLInputElement>('gift-interests').value.trim(),
        notes: $<HTMLInputElement>('gift-notes').value.trim(),
      },
      () => {
        btn.textContent = t('status.retrying', lang);
      },
    );
    if (!data.ok) {
      showError(
        errorEl,
        data.error === 'busy' || data.error === 'rate_limited' ? 'status.busy' : 'status.error',
      );
      return;
    }
    $('gift-results').hidden = false;
    if (data.gifts && data.gifts.length > 0) {
      lastGifts = data.gifts;
      renderGifts();
    } else {
      lastGifts = [];
      $('gift-list').innerHTML = '';
      const textEl = $('gift-text');
      textEl.textContent = data.text ?? '';
      textEl.hidden = false;
    }
    $('gift-results').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch {
    showError(errorEl, 'status.error');
  } finally {
    setBusy(btn, false);
  }
}

// ---------------------------------------------------------------------------
// Card Maker
// ---------------------------------------------------------------------------

async function generateCard(): Promise<void> {
  const errorEl = $('card-error');
  const to = $<HTMLInputElement>('card-to').value.trim();
  if (!to) {
    showError(errorEl, 'card.needTo');
    return;
  }
  showError(errorEl, null);
  const btn = document.querySelector<HTMLButtonElement>('#card-form .btn')!;
  const regenBtn = $<HTMLButtonElement>('regen-card');
  setBusy(btn, true);
  regenBtn.disabled = true;
  try {
    const data = await callGenerate(
      {
        mode: 'card',
        lang,
        to,
        from: $<HTMLInputElement>('card-from').value.trim(),
        tone: $<HTMLSelectElement>('card-tone').value,
        details: $<HTMLTextAreaElement>('card-details').value.trim(),
      },
      () => {
        btn.textContent = t('status.retrying', lang);
      },
    );
    if (!data.ok || !data.card) {
      showError(
        errorEl,
        data.error === 'busy' || data.error === 'rate_limited' ? 'status.busy' : 'status.error',
      );
      return;
    }
    currentCard = {
      to,
      from: $<HTMLInputElement>('card-from').value.trim(),
      headline: data.card.headline,
      message: data.card.message,
      theme: $<HTMLSelectElement>('card-theme').value,
    };
    $('card-preview-slot').innerHTML = renderCard(currentCard);
    $('card-result').hidden = false;
    $('share-status').textContent = t('share.hint', lang);
    history.replaceState(null, '', `#card=${encodeCardState(currentCard)}`);
    $('card-result').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch {
    showError(errorEl, 'status.error');
  } finally {
    setBusy(btn, false);
    regenBtn.disabled = false;
  }
}

// ---------------------------------------------------------------------------
// Tabs & language
// ---------------------------------------------------------------------------

function switchTab(which: 'gift' | 'card'): void {
  $('tab-gift').classList.toggle('active', which === 'gift');
  $('tab-card').classList.toggle('active', which === 'card');
  $('tab-gift').setAttribute('aria-selected', String(which === 'gift'));
  $('tab-card').setAttribute('aria-selected', String(which === 'card'));
  $('panel-gift').hidden = which !== 'gift';
  $('panel-card').hidden = which !== 'card';
}

function refreshDynamic(): void {
  if (sharedCard) $('shared-card-slot').innerHTML = renderCard(sharedCard);
  if (currentCard) $('card-preview-slot').innerHTML = renderCard(currentCard);
  if (lastGifts.length > 0) renderGifts();
}

// ---------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------

applyLang(lang);
refreshDynamic();

$('lang-toggle').addEventListener('click', () => {
  lang = lang === 'en' ? 'zh' : 'en';
  applyLang(lang);
  refreshDynamic();
});

$('tab-gift').addEventListener('click', () => switchTab('gift'));
$('tab-card').addEventListener('click', () => switchTab('card'));

$('gift-form').addEventListener('submit', (ev) => void onGiftSubmit(ev));
$('card-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  void generateCard();
});
$('regen-card').addEventListener('click', () => void generateCard());

// Live-preview the card style without regenerating the message.
$('card-theme').addEventListener('change', () => {
  if (!currentCard) return;
  currentCard = { ...currentCard, theme: $<HTMLSelectElement>('card-theme').value };
  $('card-preview-slot').innerHTML = renderCard(currentCard);
  history.replaceState(null, '', `#card=${encodeCardState(currentCard)}`);
});

$('copy-link').addEventListener('click', async () => {
  if (!currentCard) return;
  const url = shareUrl(currentCard);
  try {
    await navigator.clipboard.writeText(url);
    $('share-status').textContent = t('share.copied', lang);
  } catch {
    $('share-status').textContent = url;
  }
});

$('make-own').addEventListener('click', () => {
  history.replaceState(null, '', location.pathname);
  $('shared-view').hidden = true;
  switchTab('card');
  $('panel-card').scrollIntoView({ behavior: 'smooth' });
});

// Shared-card landing: #card=... opens straight into the card.
function checkHash(): void {
  const card = cardFromHash();
  if (!card) {
    // Hash cleared (e.g. browser back): drop the shared view too.
    sharedCard = null;
    $('shared-view').hidden = true;
    return;
  }
  if (!currentCard || encodeCardState(card) !== encodeCardState(currentCard)) {
    sharedCard = card;
    $('shared-card-slot').innerHTML = renderCard(card);
    $('shared-view').hidden = false;
    window.scrollTo({ top: 0 });
  }
}
checkHash();
window.addEventListener('hashchange', checkHash);
