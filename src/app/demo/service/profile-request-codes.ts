const choiceCodes: Record<string, Record<string, string>> = {
  profileRole: { Owner: 'OW', 'Owner and Doctor': 'OD', Doctor: 'DR', Staff: 'ST' },
  title: { Dr: 'DR', Mr: 'MR', Ms: 'M3', Mrs: 'M2', Mx: 'MX' },
  gender: { Male: 'MA', Female: 'FE', Transgender: 'TR', Other: 'OT', 'Prefer not to say': 'NS' }
};

const scopeCodes: Record<string, string> = { inherit: 'IN', none: 'NO', sameDay: 'SD', anyDay: 'AD' };

type AccessMatrix = Record<string, Record<string, { scope: string; others?: boolean }>>;

function encodeAccessMatrix(matrix: AccessMatrix): AccessMatrix {
  return Object.fromEntries(Object.entries(matrix).map(([module, actions]) => [
    module,
    Object.fromEntries(Object.entries(actions).map(([action, permission]) => [
      action, { ...permission, scope: scopeCodes[permission.scope] ?? permission.scope }
    ]))
  ]));
}

export function encodeProfileRequest(data: Record<string, unknown> | FormData): Record<string, unknown> | FormData {
  if (data instanceof FormData) {
    const body = new FormData();
    data.forEach((value, key) => {
      if (key === 'accessMatrix' && typeof value === 'string') {
        body.append(key, JSON.stringify(encodeAccessMatrix(JSON.parse(value))));
      } else {
        body.append(key, typeof value === 'string' ? choiceCodes[key]?.[value] ?? value : value);
      }
    });
    return body;
  }

  const body = { ...data };
  for (const [key, codes] of Object.entries(choiceCodes)) {
    const value = body[key];
    if (typeof value === 'string' && Object.hasOwn(codes, value)) body[key] = codes[value];
  }
  if (body['accessMatrix']) body['accessMatrix'] = encodeAccessMatrix(body['accessMatrix'] as AccessMatrix);
  return body;
}
