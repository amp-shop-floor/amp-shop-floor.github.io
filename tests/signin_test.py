"""Tests signing in, using the real Microsoft library and a stand-in for Microsoft 365. Nothing leaves this PC.

    python -m pip install playwright
    python tests/signin_test.py

It uses the copy of Edge already on the PC. Everything in it is made up.
"""

import base64
import json
import mimetypes
import re
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import sync_playwright

WEB = Path(__file__).resolve().parent.parent
HOME = "https://example.github.io/"
TENANT, CLIENT = "11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"


def b64(value):
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")


class Microsoft:
    def __init__(self):
        self.session = False          # is there a sign-in Microsoft already knows about?
        self.can_renew = True         # does the 24-hour renewal still work?
        self.valid = set()            # access tokens Graph accepts
        self.graph_status = 200       # what contentStream answers
        self.content_status = 302     # what /content answers
        self.names_status = 403       # what the managers' file answers
        self.names_asked = 0
        self.tv_status, self.tv_asked = 403, 0      # the TV's own list
        self.asked = []
        self.online = True
        self.prompts, self.nonces, self.made = [], {}, 0
        self.job = "Teapot"
        self.strays = []              # requests for files the page doesn't have

    def answer(self, route):
        request = route.request
        url = urlsplit(request.url)
        cors = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*"}
        send = lambda body, status=200: route.fulfill(status=status, headers=cors, content_type="application/json", body=json.dumps(body))
        if request.url.startswith(HOME):
            path = url.path.strip("/") or "index.html"
            if not (WEB / path).is_file():
                self.strays.append(path)
                return route.fulfill(status=404, body="")
            body = (WEB / path).read_text(encoding="utf-8")
            if path == "config.js":
                for name, value in (("tenantId", TENANT), ("clientId", CLIENT), ("driveId", "b!made-up")):
                    body = re.sub(name + ": '[^']*'", f"{name}: '{value}'", body)
                body = body.replace("minutesBetweenSignInTries: 15", "minutesBetweenSignInTries: 0.05")
                body = body.replace("secondsBeforeRetry: 60", "secondsBeforeRetry: 1")
            return route.fulfill(content_type=mimetypes.guess_type(path)[0] or "text/html", body=body)
        if not self.online:
            return route.abort("internetdisconnected")
        if request.method == "OPTIONS":
            return route.fulfill(status=204, headers=cors)
        if url.path.endswith("/openid-configuration"):
            base = f"https://login.microsoftonline.com/{TENANT}"
            return send({"issuer": base + "/v2.0", "authorization_endpoint": base + "/oauth2/v2.0/authorize",
                         "token_endpoint": base + "/oauth2/v2.0/token", "jwks_uri": base + "/keys"})
        if url.path.endswith("/authorize"):
            q = {k: v[0] for k, v in parse_qs(url.query).items()}
            assert q["code_challenge_method"] == "S256" and q["redirect_uri"] == HOME, q
            assert TENANT in url.path and "Sites.Selected" in q["scope"]
            prompt = q.get("prompt", "")
            self.prompts.append(prompt)
            if prompt == "none" and not self.session:
                back = "error=login_required&error_description=AADSTS50058"
            else:
                self.session = True
                code = f"code{len(self.prompts)}"
                self.nonces[code] = q["nonce"]
                back = "code=" + code
            return route.fulfill(content_type="text/html", body=f"<script>location.replace({json.dumps(q['redirect_uri'] + '#' + back + '&state=' + q['state'])})</script>")
        if url.path.endswith("/token"):
            q = {k: v[0] for k, v in parse_qs(request.post_data).items()}
            assert "client_secret" not in q
            if q["grant_type"] == "refresh_token" and not self.can_renew:
                return send({"error": "invalid_grant", "error_description": "AADSTS700084 expired"}, 400)
            self.can_renew = True
            self.made += 1
            access, now = f"access{self.made}", int(time.time())
            self.valid.add(access)
            who = {"iss": f"https://login.microsoftonline.com/{TENANT}/v2.0", "aud": CLIENT, "sub": "s", "oid": "person", "tid": TENANT,
                   "preferred_username": "ann@example.com", "name": "Ann", "iat": now, "nbf": now, "exp": now + 3600, "ver": "2.0",
                   "nonce": self.nonces.get(q.get("code"), "")}
            return send({"token_type": "Bearer", "scope": "https://graph.microsoft.com/Sites.Selected openid profile", "expires_in": 3600,
                         "access_token": access, "refresh_token": f"refresh{self.made}", "id_token": f"{b64({'alg': 'none'})}.{b64(who)}.x",
                         "client_info": b64({"uid": "person", "utid": TENANT})})
        if url.netloc == "graph.microsoft.com":
            if request.headers.get("authorization", "").removeprefix("Bearer ") not in self.valid:
                return send({}, 401)
            address = request.url.replace("%21", "!")
            if address.endswith("/drives/b!made-up/root:/shopfloor.json:/contentStream"):
                self.asked.append("contentStream")
                return send(self.data()) if self.graph_status == 200 else send({}, self.graph_status)
            if address.endswith("/drives/b!made-up/root:/shopfloor.json:/content"):
                self.asked.append("content")
                if self.content_status == 302:          # what the real one does today
                    return route.fulfill(status=302, headers={**cors, "Location": "https://example.sharepoint.com/download?tempauth=1"})
                return send(self.data()) if self.content_status == 200 else send({}, self.content_status)
            if "/tv-names.json:/" in address:
                self.tv_asked += 1
                now = datetime.now(timezone.utc).isoformat()
                return send({"schemaVersion": 1, "readAt": now, "open": True,
                             "people": [{"name": "Zelda", "doing": [{"kind": "nothing", "what": "", "where": ""}]}],
                             "counts": {"readAt": now, "in": 77, "accounted": 76, "notBooked": 1}}) if self.tv_status == 200 \
                    else send({}, self.tv_status)
            if "/clocking.json:/" in address:
                self.names_asked += 1
                return send(self.names()) if self.names_status == 200 else send({}, self.names_status)
            self.strays.append(url.path)
            return send({}, 400)
        self.strays.append(url.netloc)
        print("   unexpected request:", url.netloc, url.path)
        return route.abort()

    def data(self):
        now = datetime.now(timezone.utc).isoformat()
        monday = datetime.now().date() - timedelta(days=datetime.now().weekday())
        days = [{"date": (monday + timedelta(i)).isoformat(), "show": i % 7 < 5} for i in range(28)]
        return {"schemaVersion": 1, "publishedAt": now, "planSavedAt": now, "warnings": [], "days": days, "clocking": {"readAt": now, "in": 2, "accounted": 1, "notBooked": 1},
                "jobs": [{"priority": "1", "name": self.job, "customer": "Example Ltd", "fat": "TBC", "ship": "TBC", "sat": "TBC",
                          "finish": "Done", "weeksLate": None, "status": "On time", "class": "ok", "colour": "A9D18E"}],
                "people": [{"name": "Ann", "trade": "Wiring", "days": [{"v": "Available", "k": "free"}] * 28}]}

    def names(self):
        now = datetime.now(timezone.utc).isoformat()
        return {"schemaVersion": 1, "readAt": now, "open": True, "people": [
            {"name": "Zebedee", "state": "nothing", "doing": [{"kind": "nothing", "what": "", "where": "", "since": now}]}]}

    def next_day(self):
        """24 hours later: neither token works any more."""
        self.valid.clear()
        self.can_renew = False


failed = 0


def check(what, ok, more=""):
    global failed
    failed += not ok
    print(("pass" if ok else "FAIL") + ": " + what + ("" if ok else f"   {more}"))


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge")

        def visit(microsoft, address=""):
            context = browser.new_context()
            page = context.new_page()
            page.problems = []
            page.on("pageerror", lambda e: page.problems.append(str(e)))
            page.on("console", lambda m: page.problems.append(m.text) if "Content Security Policy" in m.text else None)
            context.route("**/*", microsoft.answer)
            page.goto(HOME + address)
            return page

        def read_again(page):
            page.evaluate("dispatchEvent(new Event('online'))")

        jobs = lambda page: page.locator("#jobs tbody").inner_text()
        wait = lambda page, text: page.get_by_text(re.compile(text)).first.wait_for(timeout=15000)

        # a person who isn't signed in
        m = Microsoft()
        page = visit(m)
        wait(page, "You're signed out")
        check("signed out: message and no data", "Teapot" not in page.content())
        check("signed out: asked Microsoft quietly, once", m.prompts == ["none"], m.prompts)
        page.get_by_role("button", name="Sign in").click()
        page.locator("#jobs td.job", has_text="Teapot").wait_for(timeout=15000)
        check("Sign in button leads to the data", m.prompts == ["none", ""], m.prompts)
        check("back on the plain address", page.url in (HOME, HOME + "#"), page.url)
        stored = page.evaluate("JSON.stringify(localStorage) + JSON.stringify(sessionStorage)")
        check("no job data or readable token kept in the browser", "Teapot" not in stored and "access1" not in stored and "refresh1" not in stored)
        m.valid.clear()
        read_again(page)
        page.wait_for_timeout(1500)
        check("a rejected token is renewed without leaving the page", len(m.prompts) == 2 and "Teapot" in jobs(page) and not page.locator("#notices .bad").count())
        check("contentStream works: /content is never tried", set(m.asked) == {"contentStream"}, m.asked)
        m.graph_status = m.content_status = 403
        read_again(page)
        wait(page, "doesn't have access")
        check("access taken away: data removed", page.locator("#jobs").is_hidden() or "Teapot" not in jobs(page))
        page.get_by_role("button", name="Use a different account").click()
        page.wait_for_timeout(2000)
        check("different account: Microsoft asks which one", m.prompts[-1] == "select_account", m.prompts)
        check("no page errors or blocked requests", not page.problems, page.problems)
        check("only ever talks to its own site, Microsoft's sign-in and Graph", not m.strays, m.strays)

        # an AMP account with no access, from the start
        for status, words in ((403, "doesn't have access"), (404, "can't be found")):
            m = Microsoft()
            m.session, m.graph_status, m.content_status = True, status, status
            page = visit(m)
            wait(page, words)
            check(f"no access ({status}): message and no data", "Teapot" not in page.content())

        # contentStream stops working
        m = Microsoft()
        m.session, m.graph_status, m.content_status = True, 400, 200
        page = visit(m)
        page.locator("#jobs td.job", has_text="Teapot").wait_for(timeout=15000)
        check("after April: falls back to /content and shows the data", m.asked == ["contentStream", "content"], m.asked)
        m = Microsoft()
        m.session, m.graph_status = True, 400
        page = visit(m)
        wait(page, "Both ways of reading it failed")
        check("both fail: says so clearly, no data", "Teapot" not in page.content())
        check("both fail: never follows the redirect", not m.strays, m.strays)

        # the clocking names. SharePoint decides who gets them
        m = Microsoft()
        m.session = True
        page = visit(m)
        page.locator("#jobs td.job", has_text="Teapot").wait_for(timeout=15000)
        page.wait_for_timeout(1000)
        first = m.names_asked
        read_again(page)
        page.wait_for_timeout(1000)
        check("not a manager: no names, no section, everything else works",
              "Zebedee" not in page.content() and page.locator("#managers").is_hidden() and "Teapot" in jobs(page))
        check("not a manager: asks once, then stops", first > 0 and m.names_asked == first, (first, m.names_asked))
        m = Microsoft()
        m.session, m.names_status = True, 200
        page = visit(m)
        page.locator("#clocked td.nm", has_text="Zebedee").wait_for(timeout=15000)
        stored = page.evaluate("JSON.stringify(localStorage) + JSON.stringify(sessionStorage)")
        check("not the TV: never asks for the TV's list", m.tv_asked == 0)
        check("manager: names shown, and never kept in the browser", "Zebedee" not in stored)
        m.names_status = 403
        read_again(page)
        page.wait_for_timeout(1500)
        check("no longer a manager: names removed", "Zebedee" not in page.content() and "Teapot" in jobs(page))

        # the TV
        m = Microsoft()
        m.session, m.names_status, m.tv_status = True, 200, 200
        page = visit(m, "?tv=1")
        page.locator("#jobs td.job", has_text="Teapot").wait_for(state="attached", timeout=15000)
        check("TV signs in by itself and stays on the TV view", page.url.startswith(HOME + "?tv=1") and m.prompts == ["none"], (page.url, m.prompts))
        m.next_day()
        m.job = "Kettle"
        read_again(page)
        page.locator("#jobs td.job", has_text="Kettle").wait_for(state="attached", timeout=15000)
        check("TV after 24 hours: renewed with nothing shown", m.prompts == ["none", "none"] and "tv=1" in page.url, m.prompts)

        m.next_day()
        m.online = False
        read_again(page)
        wait(page, "Not updating since")
        check("TV with no network: stays put with its data", "Kettle" in jobs(page) and len(m.prompts) == 2, m.prompts)

        m.online, m.session = True, False
        page.wait_for_timeout(4000)
        read_again(page)
        wait(page, "Not updating since.*signed out")
        check("TV signed out: old data still showing, with the message", "Kettle" in jobs(page))
        check("TV signed out: no button, never Microsoft's own page", page.locator("#signin").is_hidden() and set(m.prompts) == {"none"}, m.prompts)
        m.session, m.job = True, "Whisk"
        page.locator("#jobs td.job", has_text="Whisk").wait_for(state="attached", timeout=20000)
        page.wait_for_timeout(500)
        check("TV recovers by itself", not page.locator("#notices .bad").count())
        stored = page.evaluate("JSON.stringify(sessionStorage)")
        check("TV: shows its own list", m.tv_asked > 0 and "Zelda" in page.locator("#s3 .wall").inner_text(), m.tv_asked)
        check("TV: the names are never kept in the browser", "Zelda" not in page.evaluate("JSON.stringify(localStorage) + JSON.stringify(sessionStorage)"))
        check("TV: shows its own numbers", "77" in page.locator("#s3 .tiles").inner_text())
        m.tv_status = 403
        read_again(page)
        page.wait_for_timeout(1500)
        check("TV refused its list: names go, the rest stays", "Zelda" not in page.content() and "Whisk" in jobs(page))
        check("TV: never asks for the names, even if it would be allowed them", m.names_asked == 0 and not page.locator("#managers").count())
        check("TV: the kept copy is removed afterwards", "Kettle" not in stored and "Whisk" not in stored)
        check("TV: no page errors or blocked requests", not page.problems, page.problems)
        browser.close()
    print("All passed." if not failed else f"{failed} FAILED.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
