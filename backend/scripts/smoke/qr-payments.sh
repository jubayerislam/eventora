#!/usr/bin/env bash
# A2/A6 smoke test against a separate API instance on :5002 (start it with PORT=5002 CRON_SECRET=smoke-secret-123).
# Needs the demo data (pnpm seed:demo). Override the admin password with SMOKE_ADMIN_PASSWORD.
set -u
API=http://localhost:5002/api/v1
DIR=$(cd "$(dirname "$0")" && pwd)
SRV=$(cd "$DIR/../.." && pwd)
ADMIN_EMAIL=$(grep '^ADMIN_EMAIL=' $SRV/.env | cut -d= -f2-)
ADMIN_PASSWORD=${SMOKE_ADMIN_PASSWORD:-LocalTest@2026}
PASS=0; FAIL=0
j() { python -c "import sys,json
d=json.load(sys.stdin)
try:
  v=eval(sys.argv[1])
except Exception as e:
  v='ERR:'+str(e)
print(v)" "$1"; }
check() { # name expected actual
  if [ "$2" == "$3" ]; then echo "  PASS  $1 ($3)"; PASS=$((PASS+1)); else echo "  FAIL  $1 (expected $2, got $3)"; FAIL=$((FAIL+1)); fi; }
req() { # jar method path [curl args...] -> writes body to $DIR/body.json, prints status
  local jar=$1 m=$2 p=$3; shift 3
  curl -s -o $DIR/body.json -w '%{http_code}' -b $DIR/$jar.jar -c $DIR/$jar.jar -X $m "$API$p" "$@"; }
login() { curl -s -o /dev/null -w '%{http_code}' -c $DIR/$1.jar -H 'Content-Type: application/json' -d "{\"email\":\"$2\",\"password\":\"$3\"}" $API/auth/login; }
sql() { (cd $SRV && node $DIR/q.mjs "$1"); }

echo "== login"
check "admin login" 200 $(login admin "$ADMIN_EMAIL" "$ADMIN_PASSWORD")
check "owner (Farhana) login" 200 $(login owner farhana@himchariparagliding.com 'Owner@12345')
check "other owner (Nusrat) login" 200 $(login other nusrat@marinedriveadventures.com 'Owner@12345')
check "customer (Ayesha) login" 200 $(login cust ayesha.siddiqua@gmail.com 'Customer@123')
check "customer 2 (Rakib) login" 200 $(login cust2 rakib.hasan@yahoo.com 'Customer@123')

echo "== settings"
check "admin GET settings" 200 $(req admin GET /payment-settings)
echo "     receiver_mode=$(j 'd["data"]["receiver_mode"]' < body.json) hold=$(j 'd["data"]["hold_minutes"]' < body.json) screenshot_required=$(j 'd["data"]["screenshot_required"]' < body.json)"
check "customer GET admin settings -> 403" 403 $(req cust GET /payment-settings)

echo "== owner adds a Nagad account, admin approves it"
# clean leftovers of a previous smoke run
sql "update payment_account set \"isDeleted\"=true where method='NAGAD' and owner_id=(select id from owner where email='farhana@himchariparagliding.com')" >/dev/null
check "owner POST account (QR upload)" 201 $(req owner POST /payment-accounts -F method=NAGAD -F account_type=PERSONAL -F number=01614567890 -F 'holder_name=Farhana Akter' -F qr_image=@$DIR/qr.png)
ACC=$(j 'd["data"]["id"]' < body.json); echo "     account=$ACC status=$(j 'd["data"]["status"]' < body.json) qr=$(j 'd["data"]["qr_image_url"][:22]' < body.json)"
check "owner duplicate method -> 409" 409 $(req owner POST /payment-accounts -F method=NAGAD -F account_type=PERSONAL -F number=01614567890 -F 'holder_name=Farhana Akter' -F qr_image_url=https://example.com/qr.png)
EVENT=$(sql "select id from event where title='Tandem Paragliding Flight' and \"isDeleted\"=false limit 1" | j 'd[0]["id"]')
req cust GET /payment-settings/event/$EVENT >/dev/null
check "Nagad hidden from customers while pending" False $(j '"NAGAD" in [m["method"] for m in d["data"]["qr_methods"]]' < body.json)
check "owner cannot review own account -> 403" 403 $(req owner PATCH /payment-accounts/$ACC/review -H 'Content-Type: application/json' -d '{"status":"APPROVED"}')
check "admin approves account" 200 $(req admin PATCH /payment-accounts/$ACC/review -H 'Content-Type: application/json' -d '{"status":"APPROVED"}')
req cust GET /payment-settings/event/$EVENT >/dev/null
check "Nagad visible after approval" True $(j '"NAGAD" in [m["method"] for m in d["data"]["qr_methods"]]' < body.json)

echo "== customer books (slot 24-48h ahead) and pays with Nagad"
SLOT=$(sql "select id from event_slot where event_id='$EVENT' and status='OPEN' and remaining_seats>=2 and start_at > (now() at time zone 'utc') + interval '25 hours' and start_at < (now() at time zone 'utc') + interval '47 hours' order by start_at limit 1" | j 'd[0]["id"]')
SLOT2=$(sql "select id from event_slot where event_id='$EVENT' and status='OPEN' and remaining_seats>=2 and start_at > (now() at time zone 'utc') + interval '3 days' order by start_at limit 1" | j 'd[0]["id"]')
check "POST /booking payment_method=NAGAD" 201 $(req cust POST /booking -H 'Content-Type: application/json' -d "{\"slot_id\":\"$SLOT\",\"seats\":1,\"payment_method\":\"NAGAD\"}")
B1=$(j 'd["data"]["booking"]["id"]' < body.json); echo "     booking=$B1 checkoutUrl=$(j 'd["data"]["checkoutUrl"]' < body.json) status=$(j 'd["data"]["booking"]["status"]' < body.json)"
check "GET payment-options (instructions)" 200 $(req cust GET /booking/$B1/payment-options)
echo "     amount=$(j 'd["data"]["amount"]' < body.json) reference=$(j 'd["data"]["reference"]' < body.json) expires_at=$(j 'd["data"]["expires_at"]' < body.json) methods=$(j '",".join(m["method"] for m in d["data"]["methods"])' < body.json)"
NAGAD_NUM=$(j '[m for m in d["data"]["methods"] if m["method"]=="NAGAD"][0]["account"]["number"]' < body.json)
check "instructions show the owner's Nagad number" 01614567890 $NAGAD_NUM
check "other customer cannot read instructions -> 403/404" 403 $(req owner GET /booking/$B1/payment-options)
TRX="SM$(date +%s | tail -c 9)"
check "submit TrxID" 201 $(req cust POST /booking/$B1/payment-submission -F method=NAGAD -F trx_id=$TRX -F sender_number=01819998877)
SUB=$(j 'd["data"]["submission"]["id"]' < body.json)
check "submit again on same booking -> 409" 409 $(req cust POST /booking/$B1/payment-submission -F method=NAGAD -F trx_id=${TRX}X1 -F sender_number=01819998877)
check "customer cannot cancel while verifying -> 400" 400 $(req cust PATCH /booking/$B1/status -H 'Content-Type: application/json' -d '{"status":"CANCELLED"}')

echo "== duplicate TrxID on another booking -> 409"
check "second booking (hold)" 201 $(req cust POST /booking -H 'Content-Type: application/json' -d "{\"slot_id\":\"$SLOT2\",\"seats\":2,\"payment_method\":\"BKASH\"}")
B2=$(j 'd["data"]["booking"]["id"]' < body.json)
check "duplicate TrxID (lower-case, spaced) -> 409" 409 $(req cust POST /booking/$B2/payment-submission -F method=NAGAD -F "trx_id=$(echo $TRX | tr 'A-Z' 'a-z' | sed 's/./& /4')" -F sender_number=01819998877)
echo "     message: $(j 'd["message"]' < body.json)"

echo "== verification + role checks"
check "owner sees it in Payments to verify" True $(req owner GET '/payment-submissions?status=SUBMITTED' >/dev/null; j "any(r['id']=='$SUB' and r['can_verify'] for r in d['data']['data'])" < body.json)
check "customer cannot confirm -> 403" 403 $(req cust PATCH /payment-submissions/$SUB/verify -H 'Content-Type: application/json' -d '{"action":"CONFIRM"}')
check "another owner cannot confirm -> 403" 403 $(req other PATCH /payment-submissions/$SUB/verify -H 'Content-Type: application/json' -d '{"action":"CONFIRM"}')
check "owner confirms" 200 $(req owner PATCH /payment-submissions/$SUB/verify -H 'Content-Type: application/json' -d '{"action":"CONFIRM"}')
req cust GET /booking/$B1 >/dev/null
check "booking CONFIRMED" CONFIRMED $(j 'd["data"]["status"]' < body.json)
check "booking PAID" PAID $(j 'd["data"]["payment_status"]' < body.json)
check "confirm twice -> 409" 409 $(req owner PATCH /payment-submissions/$SUB/verify -H 'Content-Type: application/json' -d '{"action":"CONFIRM"}')

echo "== hold expiry releases seats"
BEFORE=$(sql "select remaining_seats from event_slot where id='$SLOT2'" | j 'd[0]["remaining_seats"]')
sql "update booking set expires_at = (now() at time zone 'utc') - interval '1 minute' where id='$B2'" >/dev/null
check "cron release-expired" 200 $(curl -s -o $DIR/body.json -w '%{http_code}' -H 'Authorization: Bearer smoke-secret-123' $API/booking/cron/release-expired)
echo "     $(j 'd["data"]' < body.json)"
AFTER=$(sql "select remaining_seats from event_slot where id='$SLOT2'" | j 'd[0]["remaining_seats"]')
check "seats released (+2)" $((BEFORE+2)) $AFTER
check "expired booking CANCELLED" CANCELLED $(sql "select status from booking where id='$B2'" | j 'd[0]["status"]')
check "submit on expired booking -> 400/410" 400 $(req cust POST /booking/$B2/payment-submission -F method=BKASH -F trx_id=ZZ$(date +%s) -F sender_number=01819998877)

echo "== cancel with refund preview (MODERATE default, 24-48h -> 50%) and manual refund"
check "refund preview" 200 $(req cust GET /booking/$B1/refund-preview)
echo "     $(j '{k:d["data"][k] for k in ("can_cancel","paid_amount","refund_percent","refund_amount","tier","policy","automatic")}' < body.json)"
PREVIEW=$(j 'd["data"]["refund_amount"]' < body.json)
check "customer cancels" 200 $(req cust PATCH /booking/$B1/status -H 'Content-Type: application/json' -d '{"status":"CANCELLED"}')
check "refund_status PENDING" PENDING $(j 'd["data"].get("refund_status")' < body.json 2>/dev/null || true)
check "refund_amount = preview" $PREVIEW $(j 'd["data"].get("refund_amount")' < body.json)
check "other owner cannot mark refunded -> 403" 403 $(req other PATCH /refunds/$B1 -H 'Content-Type: application/json' -d '{"refund_trx_id":"RFX123456"}')
check "owner sees refund due" True $(req owner GET '/refunds?refund_status=PENDING' >/dev/null; j "any(r['id']=='$B1' and r['can_mark_refunded'] for r in d['data']['data'])" < body.json)
check "owner marks refunded" 200 $(req owner PATCH /refunds/$B1 -H 'Content-Type: application/json' -d '{"refund_trx_id":"rf 7788 9900"}')
echo "     refund_status=$(j 'd["data"]["refund_status"]' < body.json) refund_trx_id=$(j 'd["data"]["refund_trx_id"]' < body.json) payment_status=$(j 'd["data"]["payment_status"]' < body.json)"
check "mark twice -> 409" 409 $(req owner PATCH /refunds/$B1 -H 'Content-Type: application/json' -d '{"refund_trx_id":"RF000000"}')

echo "== reject flow (back to PENDING, then reject + cancel)"
check "third booking" 201 $(req cust2 POST /booking -H 'Content-Type: application/json' -d "{\"slot_id\":\"$SLOT2\",\"seats\":1,\"payment_method\":\"BKASH\"}")
B3=$(j 'd["data"]["booking"]["id"]' < body.json)
check "submit" 201 $(req cust2 POST /booking/$B3/payment-submission -F method=BKASH -F trx_id=RJ$(date +%s) -F sender_number=01819998877)
S3=$(j 'd["data"]["submission"]["id"]' < body.json)
check "reject without reason -> 400" 400 $(req owner PATCH /payment-submissions/$S3/verify -H 'Content-Type: application/json' -d '{"action":"REJECT"}')
check "owner rejects (retry)" 200 $(req owner PATCH /payment-submissions/$S3/verify -H 'Content-Type: application/json' -d '{"action":"REJECT","reason":"TrxID not found"}')
check "booking back to PENDING" PENDING $(j 'd["data"]["booking"]["status"]' < body.json)
check "resubmit" 201 $(req cust2 POST /booking/$B3/payment-submission -F method=BKASH -F trx_id=RK$(date +%s) -F sender_number=01819998877)
S4=$(j 'd["data"]["submission"]["id"]' < body.json)
B3_BEFORE=$(sql "select remaining_seats from event_slot where id='$SLOT2'" | j 'd[0]["remaining_seats"]')
check "owner rejects + cancels" 200 $(req owner PATCH /payment-submissions/$S4/verify -H 'Content-Type: application/json' -d '{"action":"REJECT","reason":"Amount too low","cancel_booking":true}')
check "booking CANCELLED" CANCELLED $(j 'd["data"]["booking"]["status"]' < body.json)
check "seat released (+1)" $((B3_BEFORE+1)) $(sql "select remaining_seats from event_slot where id='$SLOT2'" | j 'd[0]["remaining_seats"]')

echo
echo "RESULT: $PASS passed, $FAIL failed"
