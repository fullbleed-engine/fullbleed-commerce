# Chrome redirect diagnostics

[Issue #41](https://github.com/fullbleed-engine/fullbleed-commerce/issues/41)
records a Chrome 155 page error after an administrator saved failure alerts.
The old run did not retain the timing of the first frame. The following
experiment isolates one way to produce the same error.

## Reproduce on loopback

Use the browser test environment from `tools/browser-requirements.txt` with
Google Chrome installed. From the repository root, run

```sh
python tools/reproduce-alert-transition.py
```

The standalone probe serves a form on a random loopback port. Each case
starts with a clean browser context. The form submits a POST and follows a
302 redirect to a fragment on a new page. Only the destination stylesheet
is delayed. There are no store credentials, WordPress scripts or plugin
assets. The probe writes `output/transition-probe/report.json` and a
Playwright trace for each case. It exits with status 1 if any page error
occurs, including the error under investigation.

On 16 December 2026, Chrome 158.0.8127.109 on Windows produced these results.

| Incoming stylesheet delay | Cross-document transition | Result |
| --- | --- | --- |
| None | Enabled | Saved, no page error |
| 3 seconds | Enabled | Saved, no page error |
| 5.3 seconds | Disabled on the isolated form | Saved, no page error |
| 5.3 seconds | Enabled | Saved, “Transition was aborted because of invalid state. Page already revealed” |

In the last trace, the outgoing `pageswap` carried a transition. The
incoming `pagereveal` arrived after 5.39 seconds without a transition.
The final page was present. The timing is specific to this experiment.
Chromium can [skip an incoming transition when clearing displayed graphics](https://chromium.googlesource.com/chromium/src/third_party/%2B/61d6ab26cce0335b8243eaa8ba27662cf64a0d4b/blink/renderer/core/frame/web_frame_widget_impl.cc).
The recorded evidence cannot establish the exact timing of the original incident.

## Compare WordPress

The [disposable store comparison](https://github.com/fullbleed-engine/fullbleed-commerce/actions/runs/49899202428)
exercised two real alert saves and an unchanged core Reading settings save.
Chrome 159.0.8154.107 and WebKit 26.6 emitted incoming transitions for all
three redirects. Firefox 155.0 emitted none. All 11 checks passed on each
browser. That run left transitions enabled and recorded every page error.

If the store check fails, open the administrator failure trace and compare
the redirect, blocking assets, first reveal and next navigation with the
core control. A slow incoming page can fail before a reload is attempted.
Waiting for the transition to settle protects the next interaction. It
cannot recover a transition the browser has already aborted.

## Automation settings

The [Chrome 159 run](https://github.com/fullbleed-engine/fullbleed-commerce/actions/runs/50130837084/job/154577403245)
recorded the error again when disabling alerts. The saved page received
`pagereveal` after 12.48 seconds without an incoming transition. The earlier
enable action and the Reading settings control both received transitions.
All three pages had WordPress’s admin transition style.

Fullbleed Pro now [dequeues that style](https://github.com/WordPress/wordpress-develop/blob/7.2/src/wp-includes/view-transitions.php#L10-L21)
only on its automation settings screen. The form still submits a POST and
redirects back to the saved settings. The browser test checks both saves,
checks that Reading settings still load the style and records all page errors.
