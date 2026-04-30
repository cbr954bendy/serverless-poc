const form = document.querySelector("#item-form");
const input = document.querySelector("#item-text");
const statusEl = document.querySelector("#status");
const itemsEl = document.querySelector("#items");
const layerDetail = document.querySelector("#layer-detail");
const tabs = document.querySelectorAll("[data-layer]");

const layerContent = {
  architecture: {
    title: "The request path",
    summary:
      "A serverless web app still has layers. The difference is that AWS owns most of the servers, scaling, patching, and availability work behind those layers.",
    facts: [
      ["Static delivery", "CloudFront serves files from S3 and forwards /api/* requests to API Gateway."],
      ["HTTP contract", "API Gateway decides which route was called and sends the request to Lambda."],
      ["Compute and storage", "Lambda runs the app logic, then DynamoDB stores or returns the data."],
    ],
    codeTitle: "Browser request",
    code: `POST /api/items
content-type: application/json

{ "text": "Hello from serverless" }`,
    callout:
      "The frontend can call a relative URL because CloudFront and API Gateway are part of the same public entry point.",
  },
  api: {
    title: "API Gateway",
    summary:
      "API Gateway is the front door for backend behavior. It turns a method and path into a stable contract that clients can call.",
    facts: [
      ["Routes", "GET /api/items lists notes, POST /api/items creates one, and DELETE /api/items/{id} removes one."],
      ["Integration", "Each route uses an AWS_PROXY integration, so the full HTTP request is passed to Lambda."],
      ["CORS", "The API allows browser requests with content-type headers and common HTTP methods."],
    ],
    codeTitle: "Terraform route",
    code: `route_key = "POST /api/items"
target    = "integrations/\${lambda_integration}"`,
    callout:
      "In bigger systems, API Gateway can also add auth, throttling, request validation, custom domains, and access logging.",
  },
  lambda: {
    title: "Lambda",
    summary:
      "Lambda is the application code. It receives the API event, decides what action to take, talks to DynamoDB, and returns an HTTP response.",
    facts: [
      ["Event shape", "The handler reads the HTTP method and raw path from API Gateway's version 2 event."],
      ["No server process", "There is no web server loop in the code. AWS invokes the function for each request."],
      ["IAM role", "The function role grants only the DynamoDB and CloudWatch permissions this demo needs."],
    ],
    codeTitle: "Handler sketch",
    code: `if method == "POST" and path == "/api/items":
    table.put_item(Item=item)
    return response(201, {"item": item})`,
    callout:
      "The function can scale horizontally because each request is isolated and the durable state lives in DynamoDB.",
  },
  dynamo: {
    title: "DynamoDB",
    summary:
      "DynamoDB is the serverless database. This demo uses a simple table with id as the partition key and on-demand billing.",
    facts: [
      ["Primary key", "Each note gets a UUID stored as the id attribute."],
      ["Access pattern", "The UI scans the small demo table to list notes and deletes by primary key."],
      ["Capacity", "PAY_PER_REQUEST keeps the demo simple because AWS handles read and write capacity automatically."],
    ],
    codeTitle: "Table shape",
    code: `id: "9d4..."
text: "Hello from serverless"
createdAt: 1777550400`,
    callout:
      "For a production table, you would design keys around known access patterns before adding indexes or filters.",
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

async function loadItems() {
  setStatus("Loading notes...");

  try {
    const response = await fetch("/api/items");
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
  const response = await fetch("/api/items", {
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
  const response = await fetch(`/api/items/${id}`, { method: "DELETE" });

  if (!response.ok) {
    setStatus("Delete failed.");
    return;
  }

  await loadItems();
}

function setStatus(message) {
  statusEl.textContent = message;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = input.value.trim();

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

for (const tab of tabs) {
  tab.addEventListener("click", () => renderLayer(tab.dataset.layer, true));
}

window.addEventListener("hashchange", () => {
  renderLayer(location.hash.replace("#", ""));
});

renderLayer(location.hash.replace("#", "") || "architecture");
loadItems();
