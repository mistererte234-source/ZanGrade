const OP_ID_KEY = 'zangrade_operator_id';
const OP_NAME_KEY = 'zangrade_operator_name';
export const OPERATOR_CHANGED_EVENT = 'zangrade:operator-changed';

function generateShortId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `op_${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`;
  }
  return `op_${Math.random().toString(36).slice(2, 10)}`;
}

export function getOperatorId(): string {
  if (typeof window === 'undefined') return 'op_server';
  try {
    let existing = window.localStorage.getItem(OP_ID_KEY);
    if (!existing) {
      existing = generateShortId();
      window.localStorage.setItem(OP_ID_KEY, existing);
    }
    return existing;
  } catch {
    return 'op_guest';
  }
}

export function getDefaultOperatorLabel(operatorId: string): string {
  const code = operatorId.replace(/^op_/, '').slice(0, 4).toUpperCase() || 'TIM';
  return `Penilai #${code}`;
}

export function getOperatorName(): string {
  if (typeof window === 'undefined') return 'Penilai';
  const id = getOperatorId();
  try {
    const saved = (window.localStorage.getItem(OP_NAME_KEY) || '').trim();
    return saved || getDefaultOperatorLabel(id);
  } catch {
    return getDefaultOperatorLabel(id);
  }
}

export function hasCustomOperatorName(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean((window.localStorage.getItem(OP_NAME_KEY) || '').trim());
  } catch {
    return false;
  }
}

export function setOperatorName(name: string): string {
  const id = getOperatorId();
  const cleaned = name.trim().slice(0, 36);
  if (typeof window !== 'undefined') {
    try {
      if (cleaned) {
        window.localStorage.setItem(OP_NAME_KEY, cleaned);
      } else {
        window.localStorage.removeItem(OP_NAME_KEY);
      }
      window.dispatchEvent(new CustomEvent(OPERATOR_CHANGED_EVENT));
    } catch {
      // ignore storage errors
    }
  }
  return cleaned || getDefaultOperatorLabel(id);
}

export function getOperatorHeaders(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const id = getOperatorId();
  const name = getOperatorName();
  return {
    'x-zangrade-operator-id': id,
    'x-zangrade-operator-name': encodeURIComponent(name),
  };
}

export function extractOperatorFromRequest(
  req: Request,
  fallbackAccountName?: string
): {
  operatorId: string;
  operatorName: string;
  auditActor: string;
} {
  const rawId = (req.headers.get('x-zangrade-operator-id') || '').trim().slice(0, 40);
  const rawEncodedName = (req.headers.get('x-zangrade-operator-name') || '').trim();
  let decodedName = '';
  if (rawEncodedName) {
    try {
      decodedName = decodeURIComponent(rawEncodedName).trim().slice(0, 36);
    } catch {
      decodedName = rawEncodedName.slice(0, 36);
    }
  }

  const operatorId = rawId || 'op_unknown';
  const accountLabel = (fallbackAccountName || 'Dosen').trim();
  const operatorName = decodedName || '';

  const auditActor =
    operatorName && operatorName.toLowerCase() !== accountLabel.toLowerCase()
      ? `${operatorName} • ${accountLabel}`
      : `${accountLabel} (Dosen)`;

  return {
    operatorId,
    operatorName: operatorName || accountLabel,
    auditActor,
  };
}
