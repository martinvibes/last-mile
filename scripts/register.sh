#!/usr/bin/env bash
# Usage: scripts/register.sh check <service>             free checks and a dry run; sends nothing
#        scripts/register.sh send  <service> --approved  signs with the wallet in .env; needs the owner's approval first
#        scripts/register.sh update <service> --approved  sends a corrected file for one Telegraph rejected; also signs
set -euo pipefail
cd "$(dirname "$0")/.."
mode=${1:-}; id=${2:-}; approved=${3:-}
[[ $mode == check || $mode == send || $mode == update ]] && [[ -n $id ]] || { sed -n '2,4p' "$0"; exit 2; }
if [[ $mode != check && $approved != --approved ]]; then
  echo "Refused: '$mode' signs with the wallet. Ask the owner about this batch, then add --approved." >&2; exit 3
fi

REGISTRY=${REGISTRY:-registry.json}
entry() { [[ -f $REGISTRY ]] && node -e "console.log(JSON.parse(require('fs').readFileSync(process.argv[1]))[process.argv[2]]?.[process.argv[3]]??'')" "$REGISTRY" "$id" "$1" || true; }
STATE=$(entry state)
if [[ $mode == update ]]; then
  [[ $STATE == rejected ]] || { echo "Refused: only a rejected service is updated, and $id is '${STATE:-not registered}'." >&2; exit 4; }
elif [[ -n $STATE ]]; then
  echo "Refused: $id is already in $REGISTRY. If that entry says 'sending', look for its transaction before removing it, or the deposit is paid twice." >&2; exit 4
fi
note() { node -e "const fs=require('fs');const [f,id,...kv]=process.argv.slice(1);const r=fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):{};r[id]={...r[id],...Object.fromEntries(kv.map(x=>[x.slice(0,x.indexOf('=')),x.slice(x.indexOf('=')+1)]))};fs.writeFileSync(f,JSON.stringify(r,null,1)+'\\n')" "$REGISTRY" "$id" "$@"; }

NODE=https://devnode.telegraphprotocol.com
DIAMOND=0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b
USDC=0xcc194e1a843B658526D0D5C431f670028582Ae17
RPC=https://ethereum-sepolia-rpc.publicnode.com
FEE=10000 # price per answer: 0.01 test USDC
FILE=${YAML_DIR:-public/yaml}/$id.yaml
[[ -f $FILE ]] || { echo "No such file: $FILE" >&2; exit 2; }
field() { node -e "const y=require('js-yaml').load(require('fs').readFileSync('$FILE','utf8'));console.log($1)"; }
SITE=$(field y.base_url); SLUG=$(field y.slug); INTENT=$(field 'y.semantics.supported_intents[0]')
URL=$SITE/yaml/$id.yaml
hash_of() { shasum -a 256 | awk '{print "0x"$1}'; }
HASH=$(hash_of < "$FILE")
bad=0; ok() { echo "ok    $1"; }; no() { echo "FAIL  $1"; bad=1; }

[[ $(curl -sf -m 20 --retry 2 "$URL" | hash_of) == "$HASH" ]] && ok "public file is the same as ours, byte for byte" || no "public file differs from ours: $URL"
[[ $(curl -s -m 20 --retry 2 -o /dev/null -w '%{http_code}' "$SITE$(field "'/v1/$id'")") == 400 ]] && ok "service is up and asks for its inputs" || no "service did not answer as expected"
slug_state=$(curl -s -m 20 --retry 2 "$NODE/engine/validator/v1/miners/$SLUG")
if [[ $mode == update ]]; then [[ $slug_state == *"\"RegistrationID\":$(entry registration_id),"* ]] && ok "name $SLUG is ours" || no "name $SLUG is not ours: ${slug_state:0:150}"
else [[ $slug_state == *"miner not found"* ]] && ok "name $SLUG is free" || no "name $SLUG is taken: ${slug_state:0:150}"; fi
[[ $(field "[y.input_schema,y.output_schema].every(x=>x&&x.type==='object')&&!!(y.intent_mapping||{})['$INTENT']") == true ]] && ok "file has input_schema, output_schema and intent_mapping" || no "file lacks input_schema, output_schema or intent_mapping, which the node requires"
state=$(curl -s -m 20 --retry 2 "$NODE/engine/v1/intents/$INTENT" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).lifecycle.state)}catch{console.log("unreadable")}})')
[[ $state == active || $state == registered ]] && ok "task type $INTENT is $state" || no "task type $INTENT is $state"

KEY=""
ENV_FILE=${ENV_FILE:-.env}
if [[ -f $ENV_FILE ]]; then KEY=$(sed -n 's/^KEY=//p' "$ENV_FILE" | tr -d "\"' \r" | head -1); fi
if [[ -n $KEY ]]; then ADDR=$(cast wallet address --private-key "$KEY"); echo "      wallet $ADDR"
else ADDR=0x000000000000000000000000000000000000dEaD; echo "      no wallet in .env yet, so the dry run uses a placeholder address"; fi
if [[ $mode == update ]]; then
  ID=$(entry registration_id)
  if dry=$(cast call $DIAMOND "updateMiner(uint256,string,bytes32,address,uint256,string[])" "$ID" "$URL" "$HASH" "$ADDR" $FEE "[\"$INTENT\"]" --from "$ADDR" --rpc-url $RPC 2>&1); then ok "dry run of the update for registration $ID passes"; else no "dry run: ${dry:0:300}"; fi
elif dry=$(cast call $DIAMOND "registerMiner(string,bytes32,address,uint256,string[])(uint256)" "$URL" "$HASH" "$ADDR" $FEE "[\"$INTENT\"]" --from "$ADDR" --rpc-url $RPC 2>&1); then ok "dry run gives registration id $dry"
elif [[ $dry == *allowance* ]]; then ok "dry run stops only at the deposit, which has not been set up for this address yet"
else no "dry run: ${dry:0:300}"; fi
[[ $bad == 0 ]] || { echo "Not ready." >&2; exit 1; }
[[ $mode != check ]] || { echo "Ready. Nothing was sent."; exit 0; }

[[ -n $KEY ]] || { echo "No KEY in .env" >&2; exit 1; }
send() { cast send "$@" --rpc-url $RPC --private-key "$KEY" --json; }
if [[ $mode == update ]]; then
  TX=$(send $DIAMOND "updateMiner(uint256,string,bytes32,address,uint256,string[])" "$ID" "$URL" "$HASH" "$ADDR" $FEE "[\"$INTENT\"]" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);if(r.status!=="0x1")process.exit(1);console.log(r.transactionHash)})')
  note state=sent "hash=$HASH" "update_tx=$TX" "updated_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "Sent the corrected file for registration $ID. Transaction $TX"; exit 0
fi
number() { cast call "$@" --rpc-url $RPC | awk '{print $1}'; }
if (( $(number $USDC "balanceOf(address)(uint256)" "$ADDR") < 1000000 )); then send $USDC "mint(address,uint256)" "$ADDR" 10000000 > /dev/null; echo "minted 10 test USDC"; fi
if (( $(number $USDC "allowance(address,address)(uint256)" "$ADDR" $DIAMOND) < 1000000 )); then send $USDC "approve(address,uint256)" $DIAMOND 5000000 > /dev/null; echo "allowed a deposit of up to 5 test USDC"; fi
REG=$(cast call $DIAMOND "registerMiner(string,bytes32,address,uint256,string[])(uint256)" "$URL" "$HASH" "$ADDR" $FEE "[\"$INTENT\"]" --from "$ADDR" --rpc-url $RPC | awk '{print $1}')
note state=sending "registration_id=$REG" "slug=$SLUG" "intent=$INTENT" "hash=$HASH" "url=$URL" "sent_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
TX=$(send $DIAMOND "registerMiner(string,bytes32,address,uint256,string[])" "$URL" "$HASH" "$ADDR" $FEE "[\"$INTENT\"]" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);if(r.status!=="0x1")process.exit(1);console.log(r.transactionHash)})')
note state=sent "tx=$TX"
echo "Sent. Registration id should be $REG (confirm it from the transaction). Transaction $TX"
