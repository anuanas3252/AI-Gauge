import type { ViewToHostMessage } from '../shared/messages';
import type {
  CardAction,
  CardView,
  LimitRowView,
  ModelView,
  ViewModel,
} from '../shared/view-model';

type PostMessage = (message: ViewToHostMessage) => void;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== undefined) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function icon(name: string): HTMLSpanElement {
  const node = element('span', `codicon codicon-${name}`);
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function status(text: string, className: string): HTMLDivElement {
  const node = element('div', className, text);
  node.setAttribute('role', 'status');
  return node;
}

function assertNever(value: never): never {
  throw new Error(`Unexpected action: ${String(value)}`);
}

function renderLimit(row: LimitRowView): HTMLLIElement {
  const item = element('li', row.dimmed ? 'limit limit--dimmed' : 'limit');
  const header = element('div', 'limit__header');
  header.append(element('span', 'limit__label', row.label));

  if (row.severity !== 'normal') {
    const label = row.severity === 'warning' ? 'Warning' : 'Critical';
    const severity = element('span', `limit__severity limit__severity--${row.severity}`);
    severity.append(icon(row.severity === 'warning' ? 'warning' : 'error'));
    severity.append(element('span', undefined, label));
    header.append(severity);
  }

  header.append(element('span', 'limit__pct', row.pctText));
  item.append(header);

  const meter = element('div', `meter meter--${row.severity}`);
  meter.setAttribute('role', 'meter');
  meter.setAttribute('aria-valuemin', '0');
  meter.setAttribute('aria-valuemax', '100');
  meter.setAttribute('aria-valuenow', String(row.pct));
  meter.setAttribute('aria-label', row.ariaLabel);
  const fill = element('div', 'meter__fill');
  fill.style.width = `${String(row.pct)}%`;
  fill.setAttribute('aria-hidden', 'true');
  meter.append(fill);
  item.append(meter);

  const details = element('div', 'limit__details');
  if (row.subLabel !== undefined) {
    details.append(element('span', undefined, row.subLabel));
  }
  if (row.resetText !== '') {
    const reset = element('span', 'limit__reset');
    if (row.resetExact === '') {
      reset.textContent = row.resetText;
    } else {
      reset.title = row.resetExact;
      const relative = element('span', undefined, row.resetText);
      relative.setAttribute('aria-hidden', 'true');
      reset.append(relative, element('span', 'visually-hidden', row.resetExact));
    }
    details.append(reset);
  }
  if (row.ageText !== undefined) {
    details.append(element('span', undefined, row.ageText));
  }
  if (details.hasChildNodes()) {
    item.append(details);
  }
  return item;
}

function modelIcon(model: ModelView): string {
  switch (model.status) {
    case 'available':
      return 'check';
    case 'locked':
      return 'lock';
    case 'overage':
      return 'credit-card';
    case 'retiring':
      return 'warning';
  }
}

function renderModel(model: ModelView): HTMLLIElement {
  const item = element('li', `model model--${model.status}`);
  item.append(icon(modelIcon(model)), element('span', 'model__name', model.name));
  if (model.isDefault) {
    item.append(element('span', 'model__badge', '(default)'));
  }
  if (model.statusText !== undefined) {
    item.append(element('span', 'model__status', model.statusText));
  } else if (model.status === 'available') {
    item.append(element('span', 'visually-hidden', 'available'));
  } else if (model.badges.length === 0) {
    item.append(element('span', 'visually-hidden', model.status));
  }
  for (const badge of model.badges) {
    item.append(element('span', 'model__badge', badge));
  }
  return item;
}

function actionPresentation(action: CardAction): { label: string; message: ViewToHostMessage } {
  switch (action.kind) {
    case 'connect':
      return { label: 'Connect Claude Code', message: { type: 'claudeConnect' } };
    case 'retry':
      return { label: 'Retry', message: { type: 'refresh' } };
    case 'openTerminal':
      return { label: action.label, message: { type: 'openTerminal', cmd: action.cmd } };
    default:
      return assertNever(action);
  }
}

function renderCard(card: CardView, post: PostMessage): HTMLElement {
  const section = element('section', 'card');
  const headingId = `card-title-${card.provider}`;
  section.setAttribute('aria-labelledby', headingId);
  const header = element('div', 'card__header');
  const heading = element('h2', undefined, card.title);
  heading.id = headingId;
  header.append(heading);
  if (card.planText !== undefined) {
    const plan = element('p', 'card__plan', card.planText);
    if (card.accountTooltip !== undefined) {
      plan.title = card.accountTooltip;
    }
    header.append(plan);
  }
  section.append(header);

  if (card.banner !== undefined) {
    section.append(status(card.banner.text, `banner banner--${card.banner.kind}`));
  }
  if (card.rows.length > 0) {
    section.append(element('h3', undefined, 'Usage'));
    const limits = element('ul', 'limits');
    limits.append(...card.rows.map(renderLimit));
    section.append(limits);
  }
  if (card.models.length > 0) {
    section.append(element('h3', undefined, 'Models'));
    const models = element('ul', 'models');
    models.append(...card.models.map(renderModel));
    section.append(models);
  }
  if (card.extras.length > 0) {
    const extras = element('ul', 'extras');
    for (const extra of card.extras) {
      extras.append(element('li', undefined, extra));
    }
    section.append(extras);
  }
  if (card.footer !== undefined) {
    section.append(element('p', 'card__footer', card.footer));
  }
  if (card.actions.length > 0) {
    const actions = element('div', 'actions');
    for (const action of card.actions) {
      const presentation = actionPresentation(action);
      const button = element('button', undefined, presentation.label);
      button.type = 'button';
      button.dataset['key'] = `${card.provider}:${action.kind}`;
      button.addEventListener('click', () => {
        post(presentation.message);
      });
      actions.append(button);
    }
    section.append(actions);
  }
  return section;
}

export function renderView(root: HTMLElement, vm: ViewModel, post: PostMessage): void {
  const active = document.activeElement;
  const focusedKey =
    active instanceof HTMLButtonElement && root.contains(active)
      ? active.dataset['key']
      : undefined;
  const content = document.createDocumentFragment();
  if (vm.notice !== undefined) {
    content.append(status(vm.notice, 'notice'));
  }
  if (vm.updatedText !== undefined) {
    content.append(element('p', 'updated', vm.updatedText));
  }
  content.append(...vm.cards.map((card) => renderCard(card, post)));
  root.replaceChildren(content);

  if (focusedKey !== undefined) {
    const focused = root.querySelector(`button[data-key="${focusedKey}"]`);
    if (focused instanceof HTMLButtonElement) {
      focused.focus({ preventScroll: true });
    }
  }
}
