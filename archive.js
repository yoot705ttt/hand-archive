"use strict";
const view = document.querySelector("#view");
const notice = document.querySelector("#notice");
const picker = document.querySelector("#picker");
const removeDialog = document.querySelector("#remove");
const key = "hand-archive.v1";
const suits = { "♠": "Spades", "♥": "Hearts", "♦": "Diamonds", "♣": "Clubs" };
const ranks = "A 2 3 4 5 6 7 8 9 10 J Q K".split(" ");
const groups = [["Hole cards", 2], ["Flop", 3], ["Turn", 1], ["River", 1]];
let cards, activeSlot, currentHand;

function loadHands() {
  const saved = localStorage.getItem(key);
  return saved === null ? structuredClone(examples) : JSON.parse(saved);
}
function changeHands(change, action) {
  try {
    const hands = loadHands();
    const result = change(hands);
    localStorage.setItem(key, JSON.stringify(hands));
    console.info(action, result);
    return result;
  } catch (error) {
    notice.textContent = error.message === "missing" ? "This hand was removed in another tab." : "Could not save your changes. Check browser storage and try again.";
    return null;
  }
}
function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value != null) node.textContent = value;
  if (className) node.className = className;
  return node;
}
function link(text, route, classes = "button") {
  const anchor = element("a", text, classes);
  anchor.href = "#" + route;
  return anchor;
}
function face(value, clickable) {
  const node = element(clickable ? "button" : "span", value || (clickable ? "+" : "—"), value ? "card" : "card empty");
  if (clickable) node.type = "button";
  return node;
}
function board(values, editable) {
  const result = element("div", null, "board");
  let index = 0;
  for (const [name, count] of groups) {
    const group = element("div", null, "group");
    const row = element("div", null, "cards");
    for (let n = 0; n < count; n++) {
      const slot = index++;
      const node = face(values[slot], editable);
      if (editable) {
        node.dataset.slot = slot;
        node.setAttribute("aria-label", name + " " + (n + 1) + ", " + (values[slot] || "choose card"));
        node.onclick = () => openPicker(slot);
      }
      row.append(node);
    }
    group.append(element("b", name), row);
    result.append(group);
  }
  return result;
}
function openPicker(slot) {
  activeSlot = slot;
  const deck = document.querySelector("#deck");
  deck.replaceChildren();
  for (const [symbol, suit] of Object.entries(suits)) {
    const row = element("div", null, "suit");
    row.append(element("b", suit));
    for (const rank of ranks) {
      const value = rank + symbol;
      const button = face(value, true);
      button.setAttribute("aria-label", rank + " of " + suit.toLowerCase());
      button.setAttribute("aria-pressed", String(value === cards[slot]));
      button.disabled = cards.includes(value) && cards[slot] !== value;
      button.onclick = () => choose(value);
      row.append(button);
    }
    deck.append(row);
  }
  document.querySelector("#clear").hidden = !cards[slot];
  picker.showModal();
}
function choose(value) {
  cards[activeSlot] = value;
  picker.close();
  view.querySelector(".board").replaceWith(board(cards, true));
  view.querySelector('[data-slot="' + activeSlot + '"]').focus();
}
function archive(hands) {
  view.innerHTML = '<div class="heading"><div><h1>Archive</h1><p class="count"></p></div><a class="button primary" href="#new">New Hand</a></div><div class="list"></div>';
  view.querySelector(".count").textContent = hands.length + (hands.length === 1 ? " saved hand" : " saved hands");
  const list = view.querySelector(".list");
  if (!hands.length) list.append(element("p", "Your saved hands will appear here."));
  for (const hand of hands.sort((a,b) => b.id - a.id)) {
    const row = link(null, "hand/" + hand.id, "row");
    const pair = element("span", null, "cards");
    pair.append(...hand.cards.slice(0,2).map(value => face(value, false)));
    row.append(element("span", String(hand.id).padStart(3,"0"), "number"), pair, element("strong", hand.title), element("time", hand.date));
    list.append(row);
  }
}
function detail(hand) {
  const sheet = element("article", null, "sheet detail");
  const meta = element("div", null, "meta");
  meta.append(element("b", "Hand " + String(hand.id).padStart(3,"0")), element("time", hand.date));
  const notes = element("section", null, "notes");
  notes.append(element("b", "Personal notes"), element("p", hand.notes || "No notes."));
  const actions = element("div", null, "actions");
  const del = element("button", "Delete");
  del.onclick = () => {
    document.querySelector("#remove-name").textContent = hand.title;
    removeDialog.showModal();
  };
  actions.append(link("Edit", "edit/" + hand.id), del);
  sheet.append(link("Back to Archive", "archive"), meta, element("h1",hand.title), board(hand.cards,false), element("hr"), notes, actions);
  view.append(sheet);
}
function editor(hand) {
  cards = hand ? [...hand.cards] : Array(7).fill("");
  view.innerHTML = '<form class="sheet"><h1></h1><p class="hint">Select a slot to choose a card.</p><hr><div class="field"><label for="title">Hand title</label><input id="title" required placeholder="Example: River check-back"></div><div class="field"><label for="notes">Notes</label><textarea id="notes" placeholder="What happened? What do you want to revisit?"></textarea></div><div class="actions"><button class="primary">Save</button></div></form>';
  const form = view.querySelector("form");
  const title = form.querySelector("input");
  const notes = form.querySelector("textarea");
  form.querySelector("h1").textContent = hand ? "Edit Hand" : "New Hand";
  form.querySelector("hr").before(board(cards,true));
  form.querySelector(".actions").append(link("Cancel", hand ? "hand/" + hand.id : "archive"));
  title.value = hand?.title || "";
  notes.value = hand?.notes || "";
  title.oninput = () => title.setCustomValidity("");
  form.onsubmit = event => {
    event.preventDefault();
    if (!title.value.trim()) {
      title.setCustomValidity("Give this hand a title.");
      title.reportValidity();
      return;
    }
    if (cards.slice(0,2).some(card => !card)) {
      notice.textContent = "Choose both hole cards before saving.";
      form.querySelector('[data-slot="' + cards.indexOf("") + '"]').focus();
      return;
    }
    const id = changeHands(hands => {
      let entry = hands.find(item => item.id === hand?.id);
      if (hand && !entry) throw new Error("missing");
      if (!entry) {
        const today = new Date();
        const date = [today.getFullYear(), String(today.getMonth()+1).padStart(2,"0"), String(today.getDate()).padStart(2,"0")].join("-");
        entry = {id: hands.reduce((max,item) => Math.max(max,item.id),0)+1, date};
        hands.push(entry);
      }
      Object.assign(entry, {title:title.value.trim(), notes:notes.value.trim(), cards:[...cards]});
      return entry.id;
    }, hand ? "Saved hand" : "Added hand");
    if (id) location.hash = "hand/" + id;
  };
}
function render() {
  if (picker.open) picker.close();
  if (removeDialog.open) removeDialog.close();
  notice.textContent = "";
  view.replaceChildren();
  const [page, id] = location.hash.slice(1).split("/");
  try {
    const hands = loadHands();
    currentHand = hands.find(item => item.id === Number(id));
    if (page === "new") editor();
    else if (currentHand && page === "edit") editor(currentHand);
    else if (currentHand && page === "hand") detail(currentHand);
    else archive(hands);
    const heading = view.querySelector("h1");
    document.title = heading.textContent + " · Hand Archive";
    heading.tabIndex = -1;
    if (location.hash) heading.focus({preventScroll:true});
    window.scrollTo(0,0);
  } catch {
    notice.textContent = "The archive could not be opened. Check that browser storage is available.";
  }
}
document.querySelector("#close").onclick = () => picker.close();
document.querySelector("#clear").onclick = () => choose("");
document.querySelector("#keep").onclick = () => removeDialog.close();
document.querySelector("#confirm").onclick = () => {
  removeDialog.close();
  if (changeHands(hands => {
    const index = hands.findIndex(item => item.id === currentHand.id);
    if (index >= 0) hands.splice(index,1);
    return currentHand.id;
  }, "Deleted hand")) location.hash = "archive";
};
window.addEventListener("hashchange",render);
window.addEventListener("storage", event => {
  if ((event.key === key || event.key === null) && !view.querySelector("form")) render();
});
render();
