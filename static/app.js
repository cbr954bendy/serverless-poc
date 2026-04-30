const form = document.querySelector("#item-form");
const input = document.querySelector("#item-text");
const statusEl = document.querySelector("#status");
const itemsEl = document.querySelector("#items");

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

loadItems();
