interface ApiEnvelope<T = unknown> {
  success: boolean;
  statusCode?: number;
  message?: string;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPage: number;
  };
  data?: T;
}

interface LoginData {
  accessToken: string;
}

interface TurfItem {
  id: string;
  name: string;
  owner?: {
    email: string;
  };
}

interface RequestResult<T> {
  status: number;
  headers: Headers;
  body: ApiEnvelope<T>;
}

const BASE_URL = process.env.VERIFY_BASE_URL || 'http://localhost:5000';
const API_URL = `${BASE_URL}/api/v1`;

let passedCount = 0;
let failedCount = 0;

const assertCheck = (name: string, condition: boolean, detail: string): void => {
  if (condition) {
    passedCount += 1;
    console.log(`PASS | ${name} — ${detail}`);
  } else {
    failedCount += 1;
    console.error(`FAIL | ${name} — ${detail}`);
  }
};

const requestJson = async <T>(
  url: string,
  options: RequestInit = {},
): Promise<RequestResult<T>> => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string> | undefined) ?? {}),
  };

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const body = (await response.json()) as ApiEnvelope<T>;
  return {
    status: response.status,
    headers: response.headers,
    body,
  };
};

const loginUser = async (email: string, password: string): Promise<string> => {
  const result = await requestJson<LoginData>(`${API_URL}/auth/login`, {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  if (result.status !== 200 || !result.body.data?.accessToken) {
    throw new Error(`Login failed for ${email}: status=${result.status}`);
  }

  return result.body.data.accessToken;
};

async function run(): Promise<void> {
  console.log(`Running TurfSync system verification against ${BASE_URL}\n`);

  // 1. Health check
  const health = await requestJson(`${BASE_URL}/`);
  assertCheck(
    '1. Health check (GET /)',
    health.status === 200 && health.body.success === true,
    `status=${health.status}`,
  );

  // 2. Auth login (ADMIN, OWNER, PLAYER) + 401 without token + 403 wrong role
  const [adminToken, owner1Token, owner2Token, playerToken] = await Promise.all([
    loginUser('admin@turfsync.com', 'Admin@123'),
    loginUser('owner@turfsync.com', 'Owner@123'),
    loginUser('owner2@turfsync.com', 'Owner@123'),
    loginUser('player@turfsync.com', 'Player@123'),
  ]);
  assertCheck(
    '2a. Role logins (ADMIN/OWNER/OWNER2/PLAYER)',
    Boolean(adminToken && owner1Token && owner2Token && playerToken),
    'all 4 tokens issued',
  );

  const meNoToken = await requestJson(`${API_URL}/auth/me`);
  assertCheck(
    '2b. Protected route without token returns 401',
    meNoToken.status === 401,
    `status=${meNoToken.status}`,
  );

  const usersAsPlayer = await requestJson(`${API_URL}/users`, {
    headers: { Authorization: `Bearer ${playerToken}` },
  });
  assertCheck(
    '2c. Wrong role (PLAYER -> GET /users) returns 403',
    usersAsPlayer.status === 403,
    `status=${usersAsPlayer.status}`,
  );

  // 3. Server-side search/filter/sort/pagination on GET /api/v1/turfs
  const turfsQuery = await requestJson<TurfItem[]>(
    `${API_URL}/turfs?sportType=FOOTBALL&sortBy=price_asc&page=1&limit=6`,
  );
  const turfItems = turfsQuery.body.data ?? [];
  assertCheck(
    '3. Turf listing filter/sort/pagination',
    turfsQuery.status === 200 && turfItems.length > 0 && Boolean(turfsQuery.body.meta),
    `status=${turfsQuery.status}, count=${turfItems.length}, total=${turfsQuery.body.meta?.total ?? 0}`,
  );

  // 4. Ownership check (Owner 2 trying to edit Owner 1's turf -> 403)
  const owner1Turf = turfItems.find((t) => t.owner?.email === 'owner@turfsync.com');
  if (!owner1Turf) {
    assertCheck('4. Ownership check (Owner 2 -> Owner 1 turf)', false, 'owner1 turf not found');
  } else {
    const crossEdit = await requestJson(`${API_URL}/turfs/${owner1Turf.id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${owner2Token}` },
      body: JSON.stringify({ location: 'Unauthorized Edit Attempt' }),
    });
    assertCheck(
      '4. Ownership check (Owner 2 -> Owner 1 turf)',
      crossEdit.status === 403,
      `status=${crossEdit.status}`,
    );
  }

  // 5. Dashboard stats + Cache-Aside X-Cache: MISS then HIT
  const dash1 = await requestJson(`${API_URL}/dashboard/stats`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const dash2 = await requestJson(`${API_URL}/dashboard/stats`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const cache1 = dash1.headers.get('x-cache');
  const cache2 = dash2.headers.get('x-cache');
  assertCheck(
    '5. Dashboard stats & Cache-Aside (MISS -> HIT)',
    dash1.status === 200 && dash2.status === 200 && cache1 === 'MISS' && cache2 === 'HIT',
    `1st=${cache1}, 2nd=${cache2}`,
  );

  // 6. Sliding Window rate limiter proof (runs last so earlier auth calls pass freely)
  let hit429 = false;
  let ratePolicy: string | null = null;
  let retryAfter: string | null = null;
  let lastStatus = 0;

  for (let i = 0; i < 12; i += 1) {
    const attempt = await requestJson(`${API_URL}/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ email: 'ratelimit.test@turfsync.com', password: 'wrongpassword' }),
    });
    lastStatus = attempt.status;
    ratePolicy = attempt.headers.get('x-ratelimit-policy');
    if (attempt.status === 429) {
      hit429 = true;
      retryAfter = attempt.headers.get('retry-after');
      break;
    }
  }

  assertCheck(
    '6. Sliding Window rate limiter returns 429',
    hit429 && ratePolicy === 'sliding-window' && Boolean(retryAfter),
    `hit429=${hit429}, lastStatus=${lastStatus}, policy=${ratePolicy}, retryAfter=${retryAfter}`,
  );

  console.log(`\nSummary: ${passedCount} passed, ${failedCount} failed`);
  if (failedCount > 0) {
    process.exitCode = 1;
  }
}

run().catch((err: unknown) => {
  console.error('Verification script failed:', err);
  process.exitCode = 1;
});
