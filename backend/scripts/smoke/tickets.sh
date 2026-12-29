#!/usr/bin/env bash
# A3 smoke test (QR e-ticket + check-in) against a separate API instance on :5002.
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
check() { if [ "$2" == "$3" ]; then echo "  PASS  $1 ($3)"; PASS=$((PASS+1)); else echo "  FAIL  $1 (expected $2, got $3)"; FAIL=$((FAIL+1)); fi; }
req() { local jar=$1 m=$2 p=$3; shift 3
  curl -s -o $DIR/body.json -w '%{http_code}' -b $DIR/$jar.jar -c $DIR/$jar.jar -X $m "$API$p" "$@"; }
jreq() { local jar=$1 m=$2 p=$3 body=$4; req $jar $m $p -H 'Content-Type: application/json' -d "$body"; }
login() { curl -s -o /dev/null -w '%{http_code}' -c $DIR/$1.jar -H 'Content-Type: application/json' -d "{\"email\":\"$2\",\"password\":\"$3\"}" $API/auth/login; }
sql() { (cd $SRV && node $DIR/q.mjs "$1"); }
msg() { j 'd["message"]' < $DIR/body.json; }

echo "== login"
check "admin login" 200 $(login admin "$ADMIN_EMAIL" "$ADMIN_PASSWORD")
check "owner (Farhana) login" 200 $(login owner farhana@himchariparagliding.com 'Owner@12345')
check "other owner (Nusrat) login" 200 $(login other nusrat@marinedriveadventures.com 'Owner@12345')
check "customer (Ayesha) login" 200 $(login cust ayesha.siddiqua@gmail.com 'Customer@123')
check "customer 2 (Rakib) login" 200 $(login cust2 rakib.hasan@yahoo.com 'Customer@123')

echo "== owner adds a slot starting in 90 minutes (check-in window open), customer books and pays"
EVENT=$(sql "select id from event where title='Tandem Paragliding Flight' and \"isDeleted\"=false limit 1" | j 'd[0]["id"]')
START=$(python -c "import datetime as t;n=t.datetime.now(t.timezone.utc)+t.timedelta(minutes=90);print(n.replace(second=0,microsecond=0).isoformat().replace('+00:00','Z'))")
END=$(python -c "import datetime as t;n=t.datetime.now(t.timezone.utc)+t.timedelta(minutes=210);print(n.replace(second=0,microsecond=0).isoformat().replace('+00:00','Z'))")
check "owner creates slot" 201 $(jreq owner POST /event/$EVENT/slots "{\"start_at\":\"$START\",\"end_at\":\"$END\",\"capacity\":10}")
SLOT=$(sql "select id from event_slot where event_id='$EVENT' and start_at='${START/T/ }'::timestamp limit 1" | j 'd[0]["id"]')
echo "     slot=$SLOT start=$START"
check "customer books (bKash)" 201 $(jreq cust POST /booking "{\"slot_id\":\"$SLOT\",\"seats\":2,\"payment_method\":\"BKASH\"}")
B1=$(j 'd["data"]["booking"]["id"]' < $DIR/body.json)
check "ticket before payment -> 400" 400 $(req cust GET /booking/$B1/ticket)
check "submit TrxID" 201 $(req cust POST /booking/$B1/payment-submission -F method=BKASH -F trx_id=TK$(date +%s) -F sender_number=01819998877)
SUB=$(j 'd["data"]["submission"]["id"]' < $DIR/body.json)
check "admin confirms payment" 200 $(jreq admin PATCH /payment-submissions/$SUB/verify '{"action":"CONFIRM"}')
check "second (unpaid) booking" 201 $(jreq cust2 POST /booking "{\"slot_id\":\"$SLOT\",\"seats\":1,\"payment_method\":\"BKASH\"}")
B2=$(j 'd["data"]["booking"]["id"]' < $DIR/body.json)

echo "== customer ticket"
check "customer GET ticket" 200 $(req cust GET /booking/$B1/ticket)
TOKEN=$(j 'd["data"]["token"]' < $DIR/body.json)
echo "     token=$TOKEN display=$(j 'd["data"]["display_code"]' < $DIR/body.json) seats=$(j 'd["data"]["seats"]' < $DIR/body.json)"
check "token has no booking id" False $(python -c "print('$B1'.replace('-','').upper()[:8] in '$TOKEN')")
check "same token on reload" "$TOKEN" $(req cust GET /booking/$B1/ticket >/dev/null; j 'd["data"]["token"]' < $DIR/body.json)
check "booking detail does not expose ticket_code" False $(req cust GET /booking/$B1 >/dev/null; j '"ticket_code" in d["data"]' < $DIR/body.json)
check "other customer GET ticket -> 404" 404 $(req cust2 GET /booking/$B1/ticket)
check "unpaid booking ticket -> 400" 400 $(req cust2 GET /booking/$B2/ticket)

echo "== check-in"
check "customer cannot scan -> 403" 403 $(jreq cust POST /check-in/scan "{\"token\":\"$TOKEN\"}")
LAST=${TOKEN: -1}; if [ "$LAST" == "Z" ]; then R=Y; else R=Z; fi
check "tampered token -> 400" 400 $(jreq owner POST /check-in/scan "{\"token\":\"${TOKEN%?}$R\"}")
echo "     message: $(msg)"
check "garbage -> 400" 400 $(jreq owner POST /check-in/scan '{"token":"hello"}')
check "another owner -> 403" 403 $(jreq other POST /check-in/scan "{\"token\":\"$TOKEN\"}")
check "valid scan -> 200" 200 $(jreq owner POST /check-in/scan "{\"token\":\"$TOKEN\"}")
echo "     message: $(msg)"
check "second scan -> 409" 409 $(jreq owner POST /check-in/scan "{\"token\":\"$TOKEN\"}")
echo "     message: $(msg)"
PRINTED=$(python -c "t='$TOKEN';b=t[2:];print('cw '+' '.join(b[i:i+4] for i in range(0,len(b),4)).lower())")
check "typed printed code (lower-case, spaces) also recognised -> 409" 409 $(jreq owner POST /check-in/scan "{\"token\":\"$PRINTED\"}")

echo "== unpaid booking with a validly signed token is rejected"
CODE2="SM$(python -c "import random;print(''.join(random.choice('0123456789ABCDEFGHJKMNPQRSTVWXYZ') for _ in range(10)))")"
sql "update booking set ticket_code='$CODE2' where id='$B2'" >/dev/null
TOKEN2=$(cd $SRV && npx tsx scripts/smoke/sign-ticket.ts $CODE2)
check "unpaid booking scan -> 400" 400 $(jreq owner POST /check-in/scan "{\"token\":\"$TOKEN2\"}")
echo "     message: $(msg)"
sql "update booking set ticket_code=null where id='$B2'" >/dev/null
check "unpaid booking manual check-in -> 400" 400 $(jreq owner PATCH /check-in/bookings/$B2 '{"action":"CHECK_IN"}')

echo "== lists, undo, no-show"
TODAY=$(python -c "import datetime as t;print((t.datetime.now(t.timezone.utc)+t.timedelta(hours=6)).date())")
SLOT_DAY=$(python -c "import datetime as t;print((t.datetime.fromisoformat('${START/Z/+00:00}')+t.timedelta(hours=6)).date())")
check "owner slots for the slot's day" 200 $(req owner GET "/check-in/slots?date=$SLOT_DAY")
check "slot listed with 2 checked-in guests" 2 $(j "[s for s in d['data']['slots'] if s['id']=='$SLOT'][0]['checked_in_guests']" < $DIR/body.json)
check "other owner does not see it" False $(req other GET "/check-in/slots?date=$SLOT_DAY" >/dev/null; j "any(s['id']=='$SLOT' for s in d['data']['slots'])" < $DIR/body.json)
check "bad date -> 400" 400 $(req owner GET "/check-in/slots?date=2026-13-40")
check "guest list" 200 $(req owner GET /check-in/slots/$SLOT/bookings)
echo "     $(j "[(r['customer']['name'], r['status'], bool(r['checked_in_at']), r['can_check_in']) for r in d['data']['bookings']]" < $DIR/body.json)"
check "other owner guest list -> 403" 403 $(req other GET /check-in/slots/$SLOT/bookings)
check "undo check-in" 200 $(jreq owner PATCH /check-in/bookings/$B1 '{"action":"UNDO"}')
check "no-show before start -> 400" 400 $(jreq owner PATCH /check-in/bookings/$B1 '{"action":"NO_SHOW"}')
check "manual check-in from the list" 200 $(jreq owner PATCH /check-in/bookings/$B1 '{"action":"CHECK_IN"}')
check "manual check-in again -> 409" 409 $(jreq owner PATCH /check-in/bookings/$B1 '{"action":"CHECK_IN"}')
check "admin sees today's slots" 200 $(req admin GET "/check-in/slots?date=$TODAY")
echo "     today: $(j "d['data']['totals']" < $DIR/body.json)"
LIVE=$(sql "select s.id from event_slot s join booking b on b.slot_id=s.id where b.ticket_code is not null and s.start_at < now() at time zone 'utc' and s.end_at > now() at time zone 'utc' limit 1" | j 'd[0]["id"]' 2>/dev/null)
if [ -n "$LIVE" ] && [ "${LIVE:0:4}" != "ERR:" ]; then
  NS=$(sql "select id from booking where slot_id='$LIVE' and status='CONFIRMED' and checked_in_at is null and no_show_at is null limit 1" | j 'd[0]["id"]')
  if [ "${NS:0:4}" != "ERR:" ]; then
    check "no-show on the live demo slot" 200 $(jreq admin PATCH /check-in/bookings/$NS '{"action":"NO_SHOW"}')
    check "undo no-show" 200 $(jreq admin PATCH /check-in/bookings/$NS '{"action":"UNDO"}')
  fi
fi

echo
echo "RESULT: $PASS passed, $FAIL failed"
