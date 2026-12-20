#!/usr/bin/env python3
"""Upload the App Store screenshots in fastlane/screenshots/en-US to the iOS version
that is being prepared ("Prepare for Submission"), using the App Store Connect API.

It needs the API key from the Codemagic "app_store_connect" integration:
APP_STORE_CONNECT_KEY_IDENTIFIER, APP_STORE_CONNECT_ISSUER_ID, APP_STORE_CONNECT_PRIVATE_KEY.
It only changes screenshots: no text, no build, no submission.
"""
import base64, re, glob, hashlib, json, os, subprocess, sys, tempfile, time, urllib.error, urllib.request

API = "https://api.appstoreconnect.apple.com/v1"
BUNDLE_ID = os.environ.get("BUNDLE_ID", "com.levidn.answerpass")
LOCALE = os.environ.get("SCREENSHOT_LOCALE", "en-US")
FOLDER = os.environ.get("SCREENSHOT_FOLDER", "fastlane/screenshots/en-US")
# "iPhone with Dynamic Island (medium display)" (1206 x 2622, 1179 x 2556).
# Apple's API names for it have changed over time, so the script tries these in order.
DISPLAY_TYPES = [t for t in os.environ.get("SCREENSHOT_DISPLAY_TYPES", "APP_IPHONE_63,APP_IPHONE_61").split(",") if t]


def b64(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def der_to_raw(der):
    # ECDSA signature: DER SEQUENCE(INTEGER r, INTEGER s) -> 64 raw bytes
    i = 2 if der[1] < 0x80 else 2 + (der[1] & 0x7F)
    out = b""
    for _ in range(2):
        n = der[i + 1]
        v = der[i + 2:i + 2 + n]
        out += v.lstrip(b"\x00").rjust(32, b"\x00")
        i += 2 + n
    return out


def key_pem():
    raw = os.environ["APP_STORE_CONNECT_PRIVATE_KEY"].strip().strip('"').strip("'")
    # Codemagic may give a pointer instead of the key itself: "@file:<path>" or "@env:<NAME>"
    for _ in range(3):
        if raw.startswith("@env:"):
            print("Key is a pointer to another variable")
            raw = os.environ.get(raw[5:], "").strip()
        elif raw.startswith("@file:") or os.path.isfile(os.path.expanduser(raw)):
            path = os.path.expanduser(raw[6:] if raw.startswith("@file:") else raw)
            print("Key is a pointer to a file; found: " + str(os.path.isfile(path)))
            raw = open(path).read() if os.path.isfile(path) else ""
    if "PRIVATE KEY" not in raw:
        kid = os.environ["APP_STORE_CONNECT_KEY_IDENTIFIER"]
        for d in ["~/private_keys", "~/.private_keys", "~/.appstoreconnect/private_keys", "./private_keys"]:
            for f in glob.glob(os.path.expanduser(d) + "/AuthKey_*.p8"):
                if kid in f or len(glob.glob(os.path.expanduser(d) + "/AuthKey_*.p8")) == 1:
                    print("Using the key file Codemagic saved on the build machine")
                    raw = open(f).read()
                    break
    # Rebuild a clean PEM whatever the value looks like (one line, spaces, \\n, quotes)
    body = re.sub(r"-----(BEGIN|END)[A-Z ]*-----", "", raw.replace("\\n", "\n"))
    body = re.sub(r"[^A-Za-z0-9+/=]", "", body)
    kind = "EC PRIVATE KEY" if "BEGIN EC PRIVATE KEY" in raw else "PRIVATE KEY"
    print(f"Key check: {len(body)} base64 characters, starts with BEGIN: {raw.lstrip().startswith('-----BEGIN')}")
    key = f"-----BEGIN {kind}-----\n" + "\n".join(body[i:i + 64] for i in range(0, len(body), 64)) + f"\n-----END {kind}-----"
    return key


def token():
    need = ["APP_STORE_CONNECT_ISSUER_ID", "APP_STORE_CONNECT_KEY_IDENTIFIER", "APP_STORE_CONNECT_PRIVATE_KEY"]
    missing = [n for n in need if not os.environ.get(n)]
    if missing:
        sys.exit("ERROR: the App Store Connect key is not available to this workflow. Missing: " + ", ".join(missing))
    key = key_pem()
    now = int(time.time())
    head = b64(json.dumps({"alg": "ES256", "kid": os.environ["APP_STORE_CONNECT_KEY_IDENTIFIER"], "typ": "JWT"}).encode())
    body = b64(json.dumps({"iss": os.environ["APP_STORE_CONNECT_ISSUER_ID"], "iat": now, "exp": now + 1100, "aud": "appstoreconnect-v1"}).encode())
    msg = (head + "." + body).encode()
    with tempfile.NamedTemporaryFile("w", suffix=".pem", delete=False) as f:
        f.write(key + "\n")
        kp = f.name
    try:
        der = subprocess.run(["openssl", "dgst", "-sha256", "-sign", kp], input=msg, capture_output=True, check=True).stdout
    except subprocess.CalledProcessError as e:
        sys.exit("ERROR: could not sign with the App Store Connect key: " + e.stderr.decode(errors="replace"))
    finally:
        os.unlink(kp)
    return head + "." + body + "." + b64(der_to_raw(der))


TOKEN = None


def call(method, path, body=None, ok=(200, 201, 204)):
    global TOKEN
    TOKEN = TOKEN or token()
    url = path if path.startswith("http") else API + path
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", "Bearer " + TOKEN)
    if data is not None:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read().decode(errors="replace")
        if e.code in ok:
            return e.code, None
        return e.code, raw


def must(status, res, what):
    if status not in (200, 201, 204):
        print(f"ERROR while {what}: HTTP {status}\n{res}")
        sys.exit(1)
    return res


def main():
    files = sorted(glob.glob(os.path.join(FOLDER, "*.jpg")) + glob.glob(os.path.join(FOLDER, "*.png")))
    if not files:
        sys.exit(f"No screenshots found in {FOLDER}")
    print(f"{len(files)} screenshots: " + ", ".join(os.path.basename(f) for f in files))

    app = must(*call("GET", f"/apps?filter[bundleId]={BUNDLE_ID}"), "finding the app")["data"]
    if not app:
        sys.exit(f"No app with bundle id {BUNDLE_ID}")
    app_id = app[0]["id"]

    versions = must(*call("GET", f"/apps/{app_id}/appStoreVersions?filter[platform]=IOS&limit=20"), "finding the version")["data"]
    editable = [v for v in versions if v["attributes"].get("appStoreState") in
                ("PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED", "INVALID_BINARY")]
    if not editable:
        sys.exit("No iOS version is open for editing (Prepare for Submission).")
    ver = editable[0]
    print(f"Version {ver['attributes']['versionString']} ({ver['attributes']['appStoreState']})")

    locs = must(*call("GET", f"/appStoreVersions/{ver['id']}/appStoreVersionLocalizations"), "finding the language")["data"]
    loc = next((l for l in locs if l["attributes"]["locale"] == LOCALE), None)
    if not loc:
        sys.exit(f"The version has no {LOCALE} language. Found: " + ", ".join(l["attributes"]["locale"] for l in locs))

    sets = must(*call("GET", f"/appStoreVersionLocalizations/{loc['id']}/appScreenshotSets"), "reading screenshot sets")["data"]
    print("Existing screenshot sets: " + (", ".join(s["attributes"]["screenshotDisplayType"] for s in sets) or "none"))

    for dt in DISPLAY_TYPES:
        print(f"\n--- Trying display type {dt}")
        sset = next((s for s in sets if s["attributes"]["screenshotDisplayType"] == dt), None)
        if not sset:
            st, res = call("POST", "/appScreenshotSets", {"data": {
                "type": "appScreenshotSets", "attributes": {"screenshotDisplayType": dt},
                "relationships": {"appStoreVersionLocalization": {"data": {"type": "appStoreVersionLocalizations", "id": loc["id"]}}}}})
            if st not in (200, 201):
                print(f"Apple does not accept {dt} here (HTTP {st}). {str(res)[:300]}")
                continue
            sset = res["data"]
        sid = sset["id"]

        # remove what is there, so the set holds exactly our screenshots in order
        old = must(*call("GET", f"/appScreenshotSets/{sid}/appScreenshots?limit=50"), "reading old screenshots")["data"]
        for o in old:
            call("DELETE", f"/appScreenshots/{o['id']}")
        if old:
            print(f"Removed {len(old)} old screenshots")

        ids, failed = [], False
        for path in files:
            blob = open(path, "rb").read()
            name = os.path.basename(path)
            res = must(*call("POST", "/appScreenshots", {"data": {
                "type": "appScreenshots", "attributes": {"fileName": name, "fileSize": len(blob)},
                "relationships": {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": sid}}}}}), f"reserving {name}")
            shot = res["data"]
            for op in shot["attributes"]["uploadOperations"]:
                part = blob[op["offset"]: op["offset"] + op["length"]]
                req = urllib.request.Request(op["url"], data=part, method=op["method"])
                for h in op.get("requestHeaders") or []:
                    req.add_header(h["name"], h["value"])
                urllib.request.urlopen(req, timeout=300).read()
            must(*call("PATCH", f"/appScreenshots/{shot['id']}", {"data": {
                "type": "appScreenshots", "id": shot["id"],
                "attributes": {"uploaded": True, "sourceFileChecksum": hashlib.md5(blob).hexdigest()}}}), f"finishing {name}")
            ids.append((shot["id"], name))
            print(f"Uploaded {name}")

        # wait for Apple to check each image
        for sid_shot, name in ids:
            state = None
            for _ in range(60):
                _, r = call("GET", f"/appScreenshots/{sid_shot}")
                d = (r or {}).get("data", {}).get("attributes", {}).get("assetDeliveryState") or {}
                state = d.get("state")
                if state in ("COMPLETE", "FAILED"):
                    break
                time.sleep(3)
            if state != "COMPLETE":
                print(f"Apple did not accept {name}: {state} {json.dumps(d.get('errors') or '')}")
                failed = True
        if failed:
            print(f"{dt} did not work; removing it and trying the next type.")
            for sid_shot, _ in ids:
                call("DELETE", f"/appScreenshots/{sid_shot}")
            continue

        # keep the order 1..7
        call("PATCH", f"/appScreenshotSets/{sid}/relationships/appScreenshots",
             {"data": [{"type": "appScreenshots", "id": i} for i, _ in ids]})
        print(f"\nDONE: {len(ids)} screenshots are in App Store Connect ({dt}).")
        return

    print("\nERROR: none of the display types worked. Send this log to Claude.")
    sys.exit(1)


if __name__ == "__main__":
    if len(sys.argv) > 2 and sys.argv[1] == "--write-fastlane-key":
        # used by the Store listing workflow: write fastlane's key file with the real key
        json.dump({"key_id": os.environ["APP_STORE_CONNECT_KEY_IDENTIFIER"],
                   "issuer_id": os.environ["APP_STORE_CONNECT_ISSUER_ID"],
                   "key": key_pem(), "in_house": False}, open(sys.argv[2], "w"))
        print("Key file for fastlane written")
    else:
        main()
