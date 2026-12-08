"""Run against WMS with dedicated HR and manager test accounts."""
import os
from getpass import getpass
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4
from playwright.sync_api import expect, sync_playwright

base = os.getenv("WMS_BASE_URL", "http://localhost:3001")
tag = uuid4().hex[:12]
name = f"QA Worker {tag}"
email = f"worker-{tag}@example.test"


def sign_in(browser, role):
    page = browser.new_page(viewport={"width": 1280, "height": 800})
    page.goto(base)
    prefix = "WMS_" + role.upper()
    account = os.getenv(prefix + "_EMAIL") or input(f"{role} test email: ")
    password = os.getenv(prefix + "_PASSWORD") or getpass(f"{role} test password: ")
    page.get_by_label("Work email").fill(account)
    page.get_by_label("Password").fill(password)
    with page.expect_response(lambda r: urlsplit(r.url).path == "/api/me") as me:
        page.get_by_role("button", name="Sign in", exact=True).click()
    assert me.value.ok and me.value.json()["role"] == role, f"Expected a {role} account"
    expect(page.get_by_role("heading", name="Worker directory")).to_be_visible()
    return page, me.value.json()["team"]


def search(page):
    page.get_by_placeholder("Search by name").fill(name)

    def matches(response):
        url = urlsplit(response.url)
        return url.path == "/api/workers" and parse_qs(url.query).get("q") == [name]

    with page.expect_response(matches) as result:
        page.get_by_role("button", name="Search", exact=True).click()
    assert result.value.ok
    return result.value.json()["workers"]


def open_profile(page):
    row = page.get_by_role("row").filter(has_text=name)
    row.get_by_role("button", name="View", exact=True).click()
    return page.get_by_role("region", name="Worker profile")


def new_worker(page, team, address, pay):
    page.get_by_role("button", name="Add worker").click()
    fields = {
        "Full name": name, "Job title": "Analyst", "Work email": address,
        "Department / team": team, "Hourly pay (CAD)": pay,
    }
    for label, value in fields.items():
        page.get_by_label(label, exact=True).fill(value)


def write(page, button, method, path, status):
    with page.expect_response(
        lambda r: r.request.method == method and urlsplit(r.url).path == path
    ) as result:
        page.get_by_role("button", name=button, exact=True).click()
    assert result.value.status == status, f"{method} {path} returned {result.value.status}"
    return result.value.json()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME"))
    hr, _ = sign_in(browser, "hr")
    manager, team = sign_in(browser, "manager")
    print(f"Testing {name} ({email})", flush=True)
    new_worker(hr, team, email, "-1")
    hr.get_by_role("button", name="Save worker").click()
    pay = hr.get_by_label("Hourly pay (CAD)")
    assert pay.evaluate("el => el.validity.rangeUnderflow")
    pay.fill("1e2")
    write(hr, "Save worker", "POST", "/api/workers", 400)
    expect(hr.get_by_role("alert")).to_contain_text("two decimal places")
    pay.fill("24.50")
    worker = write(hr, "Save worker", "POST", "/api/workers", 201)
    detail = "/api/workers/" + worker["id"]

    hr.reload()
    assert [w["id"] for w in search(hr)] == [worker["id"]]
    profile = open_profile(hr)
    expect(profile.get_by_text("$24.50", exact=True)).to_be_visible()
    profile.get_by_role("button", name="Edit", exact=True).click()
    hr.get_by_label("Job title").fill("Team Lead")
    hr.get_by_label("Hourly pay (CAD)").fill("31.75")
    write(hr, "Save worker", "PUT", detail, 200)

    hr.reload()
    assert search(hr)[0]["job_title"] == "Team Lead"
    profile = open_profile(hr)
    expect(profile.get_by_text("$31.75", exact=True)).to_be_visible()
    new_worker(hr, team, email.upper(), "20")
    write(hr, "Save worker", "POST", "/api/workers", 409)
    expect(hr.get_by_role("alert")).to_have_text("Work email already exists.")
    expect(hr.get_by_label("Full name")).to_have_value(name)
    hr.get_by_role("button", name="Cancel").click()

    assert [w["id"] for w in search(manager)] == [worker["id"]]
    expect(manager.get_by_role("cell", name=name, exact=True)).to_be_visible()
    open_profile(hr)
    hr.once("dialog", lambda dialog: dialog.accept())
    write(hr, "Mark inactive", "DELETE", detail, 200)
    manager.reload()
    assert search(manager) == []
    expect(manager.get_by_text("No matching workers.", exact=True)).to_be_visible()
    hr.reload()
    hr.get_by_label("Include inactive").check()
    assert [(w["id"], w["active"]) for w in search(hr)] == [(worker["id"], False)]
    expect(hr.get_by_role("cell", name="Inactive", exact=True)).to_be_visible()
    print(f"PASS {name}: create, edit, refresh, duplicate email, invalid pay and deactivation")
    browser.close()
