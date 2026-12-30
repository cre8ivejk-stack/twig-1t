#!/bin/bash
# 나뭇가지 1T 시작 — Finder 에서 두 번 누르면 맥에서 게임을 열고, 폰용 주소를 보여 줍니다.

cd "$(dirname "$0")" || exit 1
export PATH="$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

PORT=3002
SERVER_PID=""

line() { echo "────────────────────────────────────────────"; }

cleanup() {
  [ -n "$SERVER_PID" ] && kill "$SERVER_PID" 2>/dev/null
  echo ""
  echo "나뭇가지 1T 서버를 껐어요. 이 창은 닫아도 됩니다."
  exit 0
}
trap cleanup INT TERM HUP

show_address() {
  # .local 주소는 와이파이 숫자 주소가 바뀌어도 그대로라 폰의 게임 기록이 이어진다
  NAME="$(scutil --get LocalHostName 2>/dev/null)"
  IP="$(ipconfig getifaddr en0 2>/dev/null)"
  [ -z "$IP" ] && IP="$(ipconfig getifaddr en1 2>/dev/null)"
  echo ""
  echo "  💻 이 맥에서는: 방금 열린 브라우저 창에서 하면 돼요."
  echo ""
  if [ -z "$IP" ]; then
    echo "  📱 폰 주소: 와이파이 연결을 찾지 못했어요 (맥이 와이파이에 연결돼 있는지 확인)"
  else
    echo "  📱 폰에서는 (맥과 같은 와이파이):"
    [ -n "$NAME" ] && echo "       http://$NAME.local:$PORT"
    echo "     위 주소가 안 열리면:"
    echo "       http://$IP:$PORT"
    echo ""
    echo "     기록은 주소마다 따로 저장돼요. 폰에서는 늘 같은 주소로 열어 주세요."
  fi
  echo ""
}

clear
line
echo "  🌳 나뭇가지 1T 를 켜는 중이에요..."
line

if ! command -v node >/dev/null 2>&1; then
  echo "❌ node 를 찾지 못했어요 (~/.local/node). 라노에게 'node 설치 확인'을 부탁해 주세요."
  read -r -p "엔터를 누르면 창을 닫을 수 있어요." _
  exit 1
fi

# 이미 켜져 있으면 주소만 다시 보여 주기
if lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
  echo "이미 켜져 있어요."
  open "1t.html"
  show_address
  echo "끄려면 처음에 켰던 다른 터미널 창을 닫아 주세요."
  read -r -p "엔터를 누르면 이 창을 닫을 수 있어요." _
  exit 0
fi

node server.mjs "$PORT" &
SERVER_PID=$!

READY=0
for _ in $(seq 1 10); do
  if curl -s -o /dev/null "http://localhost:$PORT"; then READY=1; break; fi
  if ! kill -0 "$SERVER_PID" 2>/dev/null; then break; fi
  sleep 1
done
if [ "$READY" != "1" ]; then
  echo "❌ 켜지지 않았어요. 위의 글을 라노에게 보여 주세요."
  read -r -p "엔터를 누르면 닫혀요." _
  cleanup
fi

# 맥에서는 전처럼 파일로 연다 (주소로 열면 지금까지의 기록이 보이지 않는다)
open "1t.html"

clear
line
echo "  ✅ 나뭇가지 1T 가 켜졌어요!"
line
show_address
line
echo "  ⛔ 끄는 방법: 이 창을 닫거나, 이 창에서 control + C 를 누르세요."
echo "     (이 창이 열려 있는 동안만 폰에서 새로 열 수 있어요)"
line

wait "$SERVER_PID"
cleanup
