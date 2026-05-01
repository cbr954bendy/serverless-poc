const form = document.querySelector("#item-form");
const input = document.querySelector("#item-text");
const saveButton = document.querySelector("#save-button");
const statusEl = document.querySelector("#status");
const itemsEl = document.querySelector("#items");
const layerDetail = document.querySelector("#layer-detail");
const tabs = document.querySelectorAll("[data-layer]");
const signInButton = document.querySelector("#sign-in-button");
const signOutButton = document.querySelector("#sign-out-button");
const authSummary = document.querySelector("#auth-summary");

const appConfig = window.APP_CONFIG ?? {};
const authConfig = appConfig.auth;
const authStorageKey = "serverless-api-demo-auth";
const oauthStorageKey = "serverless-api-demo-oauth";
let authSession = loadAuthSession();
let authStartupError = null;

const layerContent = {
  architecture: {
    title: "The authenticated request path",
    summary:
      "A serverless app can still have a clear security boundary. Cognito issues identity tokens, API Gateway validates them, Lambda trusts the verified claims, and DynamoDB stores user-scoped data.",
    facts: [
      ["Static delivery", "CloudFront serves files from S3 and forwards /api/* requests to API Gateway."],
      ["Identity boundary", "Cognito Hosted UI signs users in and redirects back with an authorization code."],
      ["Protected API", "API Gateway rejects requests without a valid JWT before Lambda runs."],
    ],
    codeTitle: "Authenticated request",
    code: `POST /api/items
Authorization: Bearer eyJraWQiOi...
content-type: application/json

{ "text": "Hello from serverless" }`,
    callout:
      "The browser still calls a relative URL, but now each API request carries a token that proves who is making the call.",
  },
  auth: {
    title: "Cognito Auth",
    summary:
      "Cognito handles sign-up, sign-in, token issuance, and logout. This frontend uses the Hosted UI with an authorization code plus PKCE flow, which is a good fit for static browser apps.",
    facts: [
      ["Hosted UI", "The app redirects users to an AWS-managed sign-in page instead of collecting passwords itself."],
      ["JWTs", "After sign-in, Cognito returns an ID token that includes claims like sub and email."],
      ["PKCE", "The browser creates a one-time verifier so the token exchange is bound to the original sign-in request."],
    ],
    codeTitle: "OAuth shape",
    code: `GET /oauth2/authorize
  response_type=code
  scope=openid email profile
  code_challenge=...`,
    callout:
      "The app stores the token locally for the demo. Production apps should think carefully about token lifetime, refresh, and XSS protections.",
  },
  api: {
    title: "API Gateway",
    summary:
      "API Gateway is now both the HTTP front door and the authorization checkpoint. The item routes require a valid Cognito JWT; the health route stays public.",
    facts: [
      ["JWT authorizer", "The authorizer checks the token issuer and audience against the Cognito user pool and app client."],
      ["Routes", "GET /api/items, POST /api/items, and DELETE /api/items/{id} are protected."],
      ["Claims", "When validation succeeds, API Gateway passes verified claims to Lambda in the request context."],
    ],
    codeTitle: "Protected route",
    code: `authorization_type = "JWT"
authorizer_id      = aws_apigatewayv2_authorizer.jwt.id
route_key          = "POST /api/items"`,
    callout:
      "This keeps custom auth code out of Lambda and makes authentication visible at the API boundary.",
  },
  lambda: {
    title: "Lambda",
    summary:
      "Lambda receives only authorized item requests. It reads the user claims from API Gateway, writes owner metadata to each note, and filters reads by that owner.",
    facts: [
      ["User identity", "The handler reads requestContext.authorizer.jwt.claims.sub as the stable user id."],
      ["Scoped writes", "New notes include ownerSub and ownerEmail so ownership is explicit in DynamoDB."],
      ["Guarded deletes", "Delete checks the existing note owner before removing anything."],
    ],
    codeTitle: "Handler sketch",
    code: `claims = event["requestContext"]["authorizer"]["jwt"]["claims"]
item["ownerSub"] = claims["sub"]
table.put_item(Item=item)`,
    callout:
      "The function still has a small role: business logic and data ownership, not password handling or token validation.",
  },
  dynamo: {
    title: "DynamoDB",
    summary:
      "DynamoDB stores the notes and their owner. For this demo the table remains intentionally simple, while Lambda filters records by authenticated user.",
    facts: [
      ["Primary key", "Each note gets a UUID stored as the id attribute."],
      ["Owner fields", "ownerSub is the durable Cognito subject; ownerEmail is convenient display metadata."],
      ["Future shape", "A production table would likely use ownerSub as a partition key or add an index for user-based reads."],
    ],
    codeTitle: "Item shape",
    code: `id: "9d4..."
ownerSub: "cognito-user-sub"
ownerEmail: "person@example.com"
text: "Hello from serverless"`,
    callout:
      "The teaching version favors readability. The next data-modeling step would be designing keys around user-owned notes.",
  },
};

function renderLayer(layerName, updateHash = false) {
  const selectedLayer = layerContent[layerName] ? layerName : "architecture";
  const layer = layerContent[selectedLayer];

  if (updateHash) {
    history.pushState(null, "", `#${selectedLayer}`);
  }

  layerDetail.innerHTML = `
    <div class="layer-copy">
      <h3>${layer.title}</h3>
      <p>${layer.summary}</p>
      <div class="facts">
        ${layer.facts
          .map(
            ([label, text]) => `
              <div class="fact">
                <strong>${label}</strong>
                <span>${text}</span>
              </div>
            `
          )
          .join("")}
      </div>
    </div>
    <aside>
      <div class="request-card">
        <header>
          <span>${layer.codeTitle}</span>
          <span>demo</span>
        </header>
        <pre><code>${layer.code}</code></pre>
      </div>
      <div class="callout">${layer.callout}</div>
    </aside>
  `;

  for (const tab of tabs) {
    const isActive = tab.dataset.layer === selectedLayer;
    tab.classList.toggle("is-active", isActive);
    tab.setAttribute("aria-current", isActive ? "page" : "false");
  }
}

async function handleAuthCallback() {
  authStartupError = null;
  const params = new URLSearchParams(location.search);
  const code = params.get("code");
  const error = params.get("error");

  if (error) {
    authStartupError = `Sign in failed: ${params.get("error_description") ?? error}`;
    setStatus(authStartupError);
    history.replaceState(null, "", location.pathname + (location.hash || ""));
    return;
  }

  if (!code) {
    return;
  }

  if (!hasAuthConfig()) {
    authStartupError = "Auth config is not available yet. Deploy Terraform to generate config.js.";
    setStatus(authStartupError);
    return;
  }

  const oauthState = JSON.parse(sessionStorage.getItem(oauthStorageKey) || "{}");

  if (!oauthState.codeVerifier || oauthState.state !== params.get("state")) {
    authStartupError = "Sign in state did not match. Please try again from this browser tab.";
    setStatus(authStartupError);
    return;
  }

  setStatus("Completing sign in...");

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: authConfig.userPoolClientId,
    code,
    redirect_uri: authConfig.redirectUri,
    code_verifier: oauthState.codeVerifier,
  });

  const tokenResponse = await fetch(`${authConfig.cognitoDomain}/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!tokenResponse.ok) {
    const errorText = await tokenResponse.text();
    throw new Error(`Cognito token exchange failed: ${errorText || tokenResponse.status}`);
  }

  const tokens = await tokenResponse.json();
  const claims = decodeJwt(tokens.id_token);

  authSession = {
    idToken: tokens.id_token,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: Date.now() + tokens.expires_in * 1000,
    email: claims.email,
    username: claims["cognito:username"] ?? claims.username,
  };

  localStorage.setItem(authStorageKey, JSON.stringify(authSession));
  sessionStorage.removeItem(oauthStorageKey);
  history.replaceState(null, "", location.pathname + (location.hash || "#architecture"));
}

async function signIn() {
  if (!hasAuthConfig()) {
    authStartupError = "Auth config is not available yet. Deploy Terraform to generate config.js.";
    setStatus(authStartupError);
    return;
  }

  const state = crypto.randomUUID();
  const codeVerifier = base64UrlEncode(crypto.getRandomValues(new Uint8Array(32)));
  const codeChallenge = await sha256Base64Url(codeVerifier);

  sessionStorage.setItem(oauthStorageKey, JSON.stringify({ state, codeVerifier }));

  const params = new URLSearchParams({
    client_id: authConfig.userPoolClientId,
    response_type: "code",
    scope: authConfig.scopes.join(" "),
    redirect_uri: authConfig.redirectUri,
    state,
    code_challenge_method: "S256",
    code_challenge: codeChallenge,
  });

  location.assign(`${authConfig.cognitoDomain}/oauth2/authorize?${params.toString()}`);
}

function signOut(redirectToHostedLogout = true) {
  authSession = null;
  localStorage.removeItem(authStorageKey);
  sessionStorage.removeItem(oauthStorageKey);
  updateAuthUi();
  renderItems([]);
  setStatus("Signed out. Sign in to load your notes.");

  if (redirectToHostedLogout && hasAuthConfig()) {
    const params = new URLSearchParams({
      client_id: authConfig.userPoolClientId,
      logout_uri: authConfig.logoutUri,
    });

    location.assign(`${authConfig.cognitoDomain}/logout?${params.toString()}`);
  }
}

async function loadItems() {
  if (!isAuthenticated()) {
    updateAuthUi();
    renderItems([]);
    setStatus(hasAuthConfig() ? "Sign in to load your notes." : "Deploy Terraform to enable sign in and API calls.");
    return;
  }

  setStatus("Loading your notes...");

  try {
    const response = await authorizedFetch("/api/items");

    if (response.status === 401 || response.status === 403) {
      signOut(false);
      setStatus("Your session expired. Sign in again to continue.");
      return;
    }

    const data = await response.json();
    renderItems(data.items ?? []);
    setStatus(data.items?.length ? "" : "No notes yet. Add the first one.");
  } catch (error) {
    setStatus(`Could not load notes: ${error.message}`);
  }
}

function renderItems(items) {
  itemsEl.innerHTML = "";

  for (const item of items) {
    const li = document.createElement("li");
    const content = document.createElement("div");
    const text = document.createElement("p");
    const created = document.createElement("small");
    const remove = document.createElement("button");

    text.textContent = item.text;
    created.textContent = new Date(item.createdAt * 1000).toLocaleString();
    remove.textContent = "Delete";
    remove.addEventListener("click", () => deleteItem(item.id));

    content.append(text, created);
    li.append(content, remove);
    itemsEl.append(li);
  }
}

async function createItem(text) {
  const response = await authorizedFetch("/api/items", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message ?? "Create failed");
  }
}

async function deleteItem(id) {
  setStatus("Deleting note...");
  const response = await authorizedFetch(`/api/items/${id}`, { method: "DELETE" });

  if (!response.ok) {
    setStatus("Delete failed.");
    return;
  }

  await loadItems();
}

async function authorizedFetch(url, options = {}) {
  if (!isAuthenticated()) {
    throw new Error("Sign in is required.");
  }

  const headers = new Headers(options.headers || {});
  headers.set("authorization", `Bearer ${authSession.idToken}`);

  return fetch(url, { ...options, headers });
}

function hasAuthConfig() {
  return Boolean(authConfig?.userPoolClientId && authConfig?.cognitoDomain && authConfig?.redirectUri);
}

function loadAuthSession() {
  try {
    return JSON.parse(localStorage.getItem(authStorageKey));
  } catch {
    return null;
  }
}

function isAuthenticated() {
  return Boolean(authSession?.idToken && authSession.expiresAt > Date.now() + 60_000);
}

function updateAuthUi() {
  const signedIn = isAuthenticated();
  input.disabled = !signedIn;
  saveButton.disabled = !signedIn;
  signInButton.hidden = signedIn;
  signOutButton.hidden = !signedIn;
  authSummary.textContent = signedIn ? `Signed in as ${authSession.email || authSession.username || "demo user"}` : "Not signed in";
}

function decodeJwt(token) {
  const [, payload] = token.split(".");
  const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  return JSON.parse(atob(padded));
}

function base64UrlEncode(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256Base64Url(value) {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return base64UrlEncode(new Uint8Array(digest));
}

function setStatus(message) {
  statusEl.textContent = message;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = input.value.trim();

  if (!isAuthenticated()) {
    setStatus("Sign in before saving a note.");
    return;
  }

  if (!text) {
    input.focus();
    return;
  }

  setStatus("Saving note...");

  try {
    await createItem(text);
    input.value = "";
    await loadItems();
  } catch (error) {
    setStatus(error.message);
  }
});

signInButton.addEventListener("click", signIn);
signOutButton.addEventListener("click", () => signOut(true));

for (const tab of tabs) {
  tab.addEventListener("click", () => renderLayer(tab.dataset.layer, true));
}

window.addEventListener("hashchange", () => {
  renderLayer(location.hash.replace("#", ""));
});

renderLayer(location.hash.replace("#", "") || "architecture");

handleAuthCallback()
  .catch((error) => {
    authStartupError = error.message;
    setStatus(error.message);
  })
  .finally(() => {
    updateAuthUi();

    if (authStartupError) {
      return;
    }

    loadItems();
  });
