// Mounts the assistant inside the existing page. Load it with:
//   <script type="module" src="/site.js"></script>
// The page needs the mount markup from the assistant panel in index.html.
//
// This site has no irreversible actions, so there is no confirmation dialog
// to fill in: DIALOGS stays empty and review() falls through to the
// runtime's own dialog. The booking action only opens the site's own
// booking chat; nothing is sent.
/**
 * Boots the browser runtime in the page's assistant panel.
 *
 * It points the runtime at this folder, so the manifest, network and actions load from
 * the same place as the page.
 */
export class AssistantMount {
  /**
   * The first chat message once the visitor has a key: what the assistant can do here.
   */
  static GREETING =
    "I can tell you about Adekunle's services, pricing, timeline and past work, and start a project booking for you. What would you like to know?";

  /**
   * The confirmation dialog's words for each irreversible action. This site
   * has none, so this stays empty.
   */
  static DIALOGS = {};

  /**
   * Boot the runtime and report the result in the status line.
   *
   * The panel starts hidden; the runtime still boots into it, and the
   * panel shows the result when the visitor opens it.
   *
   * :return: The runtime engine, or null when boot failed.
   */
  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      // Load the runtime here, so a missing or broken runtime is reported too.
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      const needsKey = AssistantMount.needsKey(booted.engine);
      status.textContent = needsKey
        ? "Assistant needs your AI provider key. Add it in AI model settings below."
        : "Assistant connected to this page.";
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      // The page must keep working without the assistant.
      status.textContent =
        "The assistant could not load. You can still use the page directly.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * Tell whether the chat needs the visitor's key before it can answer. This is the same
   * test as the runtime's "API key required" badge in runtime/ui.js.
   *
   * :param engine: The runtime's engine.
   * :return: True when the site uses a real model, does not pay for it, and has no key.
   */
  static needsKey(engine) {
    return (
      !engine.mockLLM &&
      !engine.publisherFundedLLM &&
      (!engine.byokKey || engine.byokKey === "demo")
    );
  }

  /**
   * Replace the runtime's general first chat message with GREETING. "New chat" keeps the
   * first message, so the greeting stays for the whole visit.
   */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  /**
   * Ask the visitor to confirm actions before they run. This site has no
   * irreversible actions of its own, so every item gets the runtime's own
   * dialog. The DIALOGS check is kept so a future irreversible action only
   * needs an entry there.
   *
   * :param items: The actions waiting for confirmation, each with action, origin, effect
   *   and arguments.
   * :return: True when the visitor confirms.
   */
  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (
          item.origin === pageOrigin &&
          Object.hasOwn(AssistantMount.DIALOGS, item.action)
        ) {
          throw new Error(
            `Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`,
          );
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(
        AssistantMount.openDialog.bind(null, content),
      );
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Ask the visitor, with the runtime's consent card, whether to contact a partner site.
   * Focus the card while it waits, then put focus back in the chat.
   *
   * :param info: What the card shows, such as the partner's label and host and the request.
   * :return: The card's answer, unchanged: "allow", "always" or "decline".
   */
  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /**
   * Name the newest consent card after its title, for screen readers. Move focus to that
   * title when focus is in the chat or on the page body, not from the page's own form.
   */
  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    title.tabIndex = -1;
    title.focus();
  }

  /**
   * Work out what the dialog says for one action: its words from DIALOGS, the readable
   * details and the exact call. This is plain data, so tests can check it.
   *
   * :param item: An action waiting for confirmation, with action, origin, effect and
   *   arguments.
   * :return: The title, sentence, button labels, details, exact call text and the
   *   site's refusal, if any.
   */
  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details: details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  /**
   * Give the readable details of one irreversible action. This site has none,
   * so this always returns an empty object.
   *
   * :param action: The action name.
   * :param args: The action's arguments.
   * :return: {} always.
   */
  static reviewDetails(action, args) {
    return {};
  }

  /**
   * Open the confirmation dialog: a question, a plain sentence, the readable details,
   * the exact call under "Technical details", and two buttons.
   *
   * :param content: What the dialog says, from dialogContent().
   * :param resolve: Receives true when the visitor confirms, and false otherwise.
   */
  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      exact.open = true;
    }
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener(
      "click",
      dialog.close.bind(dialog, "confirm"),
    );
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener(
      "click",
      dialog.close.bind(dialog, "decline"),
    );
    dialog.addEventListener(
      "close",
      AssistantMount.finishDialog.bind(null, dialog, resolve),
    );
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  /**
   * Remove the closed dialog and report the visitor's choice.
   *
   * :param dialog: The dialog, already closed.
   * :param resolve: Receives true when the visitor pressed the confirm button.
   */
  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  /**
   * Put focus back in the chat input when a dialog or the consent card left it on the
   * page body.
   */
  static keepFocusInChat() {
    if (
      document.activeElement === document.body ||
      document.activeElement === null
    ) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

// Header "Ask Adekunle" button, (?) tooltip and assistant panel.
//
// The assistant used to sit in a section in the page body, which put two
// question boxes on the homepage. It now lives in a panel that the header
// button opens, with a (?) next to the button that explains what it does.
// The panel is hidden by default; the [hidden] rule in styles.css must win
// over the panel's display, or it shows on page load.
const askButton = document.querySelector("#ask-adekunle-button");
const askHelp = document.querySelector(".ask-help");
const askTooltip = document.querySelector("#ask-tooltip");
const assistantPanel = document.querySelector("#assistant-panel");
const assistantClose = document.querySelector(".assistant-close");
let tooltipPinned = false;

function openAssistantPanel() {
  const menuButton = document.querySelector(".menu-toggle");
  if (menuButton && menuButton.getAttribute("aria-expanded") === "true") {
    menuButton.click();
  }
  assistantPanel.hidden = false;
  askButton.setAttribute("aria-expanded", "true");
  assistantClose.focus();
  document.addEventListener("keydown", onAssistantPanelKeydown);
  document.addEventListener("click", onAssistantPanelOutsideClick);
}

function closeAssistantPanel() {
  assistantPanel.hidden = true;
  askButton.setAttribute("aria-expanded", "false");
  document.removeEventListener("keydown", onAssistantPanelKeydown);
  document.removeEventListener("click", onAssistantPanelOutsideClick);
  askButton.focus();
}

function onAssistantPanelKeydown(event) {
  if (event.key === "Escape") {
    event.preventDefault();
    closeAssistantPanel();
  }
}

function onAssistantPanelOutsideClick(event) {
  if (assistantPanel.hidden) return;
  if (assistantPanel.contains(event.target)) return;
  if (askButton.contains(event.target)) return;
  closeAssistantPanel();
}

function showAskTooltip() {
  askTooltip.hidden = false;
  askHelp.setAttribute("aria-expanded", "true");
}

function hideAskTooltip() {
  if (tooltipPinned) return;
  askTooltip.hidden = true;
  askHelp.setAttribute("aria-expanded", "false");
}

function wireAssistantHeader() {
  if (
    !askButton ||
    !askHelp ||
    !askTooltip ||
    !assistantPanel ||
    !assistantClose
  ) {
    return;
  }
  askButton.addEventListener("click", () => {
    if (assistantPanel.hidden) {
      openAssistantPanel();
    } else {
      closeAssistantPanel();
    }
  });
  assistantClose.addEventListener("click", closeAssistantPanel);
  askHelp.addEventListener("mouseenter", showAskTooltip);
  askHelp.addEventListener("mouseleave", hideAskTooltip);
  askHelp.addEventListener("focus", showAskTooltip);
  askHelp.addEventListener("blur", hideAskTooltip);
  askHelp.addEventListener("click", () => {
    tooltipPinned = !tooltipPinned;
    if (tooltipPinned) {
      showAskTooltip();
    } else {
      hideAskTooltip();
    }
  });
  document.addEventListener("click", (event) => {
    if (!tooltipPinned) return;
    if (askHelp.contains(event.target)) return;
    if (askTooltip.contains(event.target)) return;
    tooltipPinned = false;
    hideAskTooltip();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && tooltipPinned) {
      tooltipPinned = false;
      hideAskTooltip();
    }
  });
}

// Boot only in a browser. Node tests import this file to check the dialog's words.
if (typeof window !== "undefined") {
  wireAssistantHeader();
  await AssistantMount.start();
}
