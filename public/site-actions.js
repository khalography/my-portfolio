// Registers this website's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the
// names in "actions.agentTools" become model tools, called website_<name>.
//
// The actions wrap the page object the chat widget publishes on window
// (window.AdekunlePage, set by src/chatbot.js), so the assistant and the
// widget share one set of rules and one set of grounded answers. The page
// object is read lazily inside each execute, so boot order does not matter.
// Operations return {ok: false, reason} when they refuse, before changing
// anything, and throw only on unexpected failures. A throw is reported as
// "unknown" and the agent must not retry it.

function page() {
  if (typeof window === "undefined" || !window.AdekunlePage) {
    throw new Error("The site's page object is not ready yet.");
  }
  return window.AdekunlePage;
}

function emptySchema() {
  return { type: "object", properties: {}, additionalProperties: false };
}

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getServicesAction());
    actions.register(SiteActions.getPricingAction());
    actions.register(SiteActions.getTimelineAction());
    actions.register(SiteActions.getProcessAction());
    actions.register(SiteActions.getWorkAction());
    actions.register(SiteActions.getContactAction());
    actions.register(SiteActions.getAboutAction());
    actions.register(SiteActions.startBookingAction());
  }

  static getServicesAction() {
    return {
      name: "get_services",
      description:
        "Read the services Adekunle offers: website development, AI automation, AI agents, Web3 projects and tech consulting. Call it when the visitor asks what he does, what he can build, or which service fits their project, and again in each turn that needs it. Returns the service list and a short description of each. Does not start a booking.",
      effect: "read",
      inputSchema: emptySchema(),
      execute: () => page().getServices(),
    };
  }

  static getPricingAction() {
    return {
      name: "get_pricing",
      description:
        "Read how pricing works: there is no fixed price list, because every project is different, and a clear quote is given after a short chat, before any work starts. Call it when the visitor asks how much something costs, about a budget or a quote, and again in each turn that needs it. Never invent a price: the result has none.",
      effect: "read",
      inputSchema: emptySchema(),
      execute: () => page().getPricing(),
    };
  }

  static getTimelineAction() {
    return {
      name: "get_timeline",
      description:
        "Read how long a project takes: it depends on the size, a simple website is usually ready quickly and a larger build takes longer, and a timeline is confirmed before starting. Call it when the visitor asks how long something takes, about delivery or turnaround, and again in each turn that needs it. Never invent a date.",
      effect: "read",
      inputSchema: emptySchema(),
      execute: () => page().getTimeline(),
    };
  }

  static getProcessAction() {
    return {
      name: "get_process",
      description:
        "Read the four steps of working with Adekunle: a short chat, a clear quote and timeline, building with review, then launch and handover. Call it when the visitor asks how it works, what the steps are, or how to start, and again in each turn that needs it.",
      effect: "read",
      inputSchema: emptySchema(),
      execute: () => page().getProcess(),
    };
  }

  static getWorkAction() {
    return {
      name: "get_work",
      description:
        "Read recent work, with a link to each project page: FST Engineering, Pnyx, Circuit Breakers, Valuegain Global Services, Onchain Mutineers and Loading Portal. Call it when the visitor asks for examples, past work or a portfolio, and again in each turn that needs it. Returns the project list with links, so give the visitor the link to the project they ask about.",
      effect: "read",
      inputSchema: emptySchema(),
      execute: () => page().getWork(),
    };
  }

  static getContactAction() {
    return {
      name: "get_contact",
      description:
        "Read how to reach Adekunle: email hello@adekunle.space, WhatsApp +234 815 313 7879, X @restnett, based in Lagos, Nigeria. Call it when the visitor asks how to contact him, for an email, phone or WhatsApp, and again in each turn that needs it.",
      effect: "read",
      inputSchema: emptySchema(),
      execute: () => page().getContact(),
    };
  }

  static getAboutAction() {
    return {
      name: "get_about",
      description:
        "Read who Adekunle is: an independent AI developer based in Lagos, Nigeria, who builds websites, AI agents and automations for small businesses, and has done this for over 25 clients. Call it when the visitor asks who he is, about his background or experience, and again in each turn that needs it.",
      effect: "read",
      inputSchema: emptySchema(),
      execute: () => page().getAbout(),
    };
  }

  static startBookingAction() {
    return {
      name: "start_booking",
      description:
        "Start a project booking. Call it only when the visitor asks to start a project, hire Adekunle or get started. It opens the site's own booking chat, which asks for the visitor's name, then the service, then a short message, and then shows a WhatsApp link to continue. Returns a confirmation that the booking chat is open. Does not send anything and does not collect the details itself.",
      effect: "write",
      inputSchema: emptySchema(),
      execute: () => page().startBooking(),
    };
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
