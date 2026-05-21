/**
 * Diff preview hover card — injected on PR detail pages.
 *
 * Phase 1: skeleton and hover infrastructure only.
 * When the user hovers a file link in the "Files changed" tab, this module
 * will show a compact diff summary card. Full implementation in Phase 2.
 */

import { MSG } from '@/shared/constants';
import type { PRFile } from '@/api/types';

const CARD_ID = 'heron-diff-card';
const HOVER_DELAY_MS = 350;

// ─── Hover card element ───────────────────────────────────────────────────────

function getOrCreateCard(): HTMLElement {
  let card = document.getElementById(CARD_ID);
  if (card !== null) return card;

  card = document.createElement('div');
  card.id = CARD_ID;
  card.setAttribute('data-heron', 'true');
  card.style.cssText = [
    'position: fixed',
    'z-index: 9999',
    'min-width: 280px',
    'max-width: 480px',
    'background: #161b22',
    'border: 1px solid #30363d',
    'border-radius: 6px',
    'box-shadow: 0 8px 24px rgba(1,4,9,0.5)',
    'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    'font-size: 12px',
    'color: #e6edf3',
    'padding: 12px',
    'pointer-events: none',
    'display: none',
  ].join('; ');

  document.body.appendChild(card);
  return card;
}

function showCard(card: HTMLElement, files: PRFile[], anchorRect: DOMRect): void {
  const additions = files.reduce((s, f) => s + f.additions, 0);
  const deletions = files.reduce((s, f) => s + f.deletions, 0);

  card.innerHTML = '';

  const header = document.createElement('div');
  header.style.cssText = 'font-weight: 600; margin-bottom: 8px; color: #e6edf3';
  header.textContent = `${files.length} file${files.length === 1 ? '' : 's'} changed`;

  const stats = document.createElement('div');
  stats.style.cssText = 'display: flex; gap: 12px; margin-bottom: 8px';

  const addStat = document.createElement('span');
  addStat.style.color = '#3fb950';
  addStat.textContent = `+${additions}`;

  const delStat = document.createElement('span');
  delStat.style.color = '#f85149';
  delStat.textContent = `−${deletions}`;

  stats.append(addStat, delStat);

  const fileList = document.createElement('ul');
  fileList.style.cssText = 'margin: 0; padding: 0; list-style: none';

  // Show up to 5 files; truncate the rest
  const shown = files.slice(0, 5);
  for (const file of shown) {
    const li = document.createElement('li');
    li.style.cssText =
      'overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #7d8590; padding: 1px 0';
    li.title = file.filename;
    li.textContent = file.filename;
    fileList.appendChild(li);
  }

  if (files.length > 5) {
    const more = document.createElement('li');
    more.style.cssText = 'color: #7d8590; padding-top: 4px';
    more.textContent = `…and ${files.length - 5} more`;
    fileList.appendChild(more);
  }

  card.append(header, stats, fileList);

  // Position: prefer below the anchor, flip up if off-screen
  const top = anchorRect.bottom + window.scrollY + 6;
  const left = Math.min(anchorRect.left, window.innerWidth - 500);

  card.style.top = `${top}px`;
  card.style.left = `${Math.max(8, left)}px`;
  card.style.display = 'block';
}

function hideCard(): void {
  const card = document.getElementById(CARD_ID);
  if (card !== null) card.style.display = 'none';
}

// ─── Hover listener management ────────────────────────────────────────────────

let hoverTimer: ReturnType<typeof setTimeout> | null = null;

function extractPRCoords(): { owner: string; repo: string; prNumber: number } | null {
  const match = window.location.pathname.match(/^\/([^/]+)\/([^/]+)\/pull\/(\d+)/);
  if (match === null) return null;
  return { owner: match[1], repo: match[2], prNumber: parseInt(match[3], 10) };
}

function onFileAnchorEnter(event: MouseEvent): void {
  const coords = extractPRCoords();
  if (coords === null) return;

  const target = event.currentTarget as HTMLElement;
  const rect = target.getBoundingClientRect();

  if (hoverTimer !== null) clearTimeout(hoverTimer);
  hoverTimer = setTimeout(() => {
    chrome.runtime.sendMessage(
      {
        type: MSG.FETCH_PR_FILES,
        owner: coords.owner,
        repo: coords.repo,
        prNumber: coords.prNumber,
      },
      (response: unknown) => {
        if (chrome.runtime.lastError !== undefined) return;
        const res = response as { ok: boolean; data?: PRFile[] };
        if (res.ok && res.data !== undefined) {
          showCard(getOrCreateCard(), res.data, rect);
        }
      },
    );
  }, HOVER_DELAY_MS);
}

function onFileAnchorLeave(): void {
  if (hoverTimer !== null) {
    clearTimeout(hoverTimer);
    hoverTimer = null;
  }
  hideCard();
}

// ─── Public interface ─────────────────────────────────────────────────────────

let attachedAnchors: Array<HTMLElement> = [];

export function initDiffPreview(): void {
  // Files-changed tab header link — e.g. "Files changed (12)"
  const fileAnchors = Array.from(
    document.querySelectorAll<HTMLElement>(
      'a[href*="/files"], .tabnav-tab[href*="/files"]',
    ),
  );

  for (const anchor of fileAnchors) {
    anchor.addEventListener('mouseenter', onFileAnchorEnter);
    anchor.addEventListener('mouseleave', onFileAnchorLeave);
    attachedAnchors.push(anchor);
  }
}

export function destroyDiffPreview(): void {
  for (const anchor of attachedAnchors) {
    anchor.removeEventListener('mouseenter', onFileAnchorEnter);
    anchor.removeEventListener('mouseleave', onFileAnchorLeave);
  }
  attachedAnchors = [];

  if (hoverTimer !== null) {
    clearTimeout(hoverTimer);
    hoverTimer = null;
  }

  document.getElementById(CARD_ID)?.remove();
}
