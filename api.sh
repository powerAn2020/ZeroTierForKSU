#!/system/bin/sh

###
### ZeroTier for KSU - api.sh
###
### Usage:
###   api.sh <api_type> [options]
###
### Options:
###   -h                                            -- Show this message.
###   <api_type>   local/central
###     local
###       status                                    -- Show Node Status
###       service                                    -- Manage Zerotier-One Service Status
###         action     value:[ start | stop ]
###       network                                   -- When the action is "list", "networkid" and "bodydata" are optional. When the action is "leave", "bodydata" is optional. When the action is "join", "networkid" and "bodydata" are required.
###         action     value:[ list | leave | join ]
###         networkid  value:[ networkid ](optional)
###         bodydata   value:[ JSON object ](optional)
###       peer                                      -- All the nodes your node knows about
###       firewall                                  -- Control the firewall to allow traffic into port 9993
###         action     value:[ A | D ]
###       router                                    -- Set the Zerotier traffic routing method
###         router     value:[ routing | main ]
###         action     value:[ A | D ]
###       moon                                      -- Join Private Root Servers
###         action     value:[ orbit | deorbit ]
###         moonid     value:[ moonid ]
###     central
###       status                                    -- Show Center Status
###       network                                   -- When the action is "list", "networkid" and "bodydata" are optional. When the action is "remove", "bodydata" is optional. When the action is "add", No parameters are required. When the action is "modify", "networkid" and "bodydata" are required.
###         action     value:[ list | remove | add | modify ]
###         networkid  value:[ networkid ](optional)
###         bodydata   value:[ JSON object ](optional)
###       member                                     -- When the action is "list", "bodydata" and "memberID" are optional. When the action is "remove", "bodydata" is optional. When the action is "modify", "networkid", "memberID" and "bodydata" are required.
###         action     value:[ list | remove | modify ]
###         networkid  value:[ networkid ] (optional)
###         memberID   value:[ memberID ] (optional)
###         bodydata   value:[ JSON object ] (optional)
###     apiToken                                    -- Manage the tokenAuth for accessing the central API
###       action       value:[ show | update ]
###       key          value:[ apiToken ]
###     dns                                         -- Manage the custom DNS servers for curl
###       action       value:[ show | update ]
###       servers      value:[ dns_servers ]
###     paused                                      -- Manage temporarily paused networks/moons snapshots
###       kind         value:[ network | moon ]
###       action       value:[ get | set ]
###       payload      value:[ base64 encoded JSON array ] (required for set)
###     moon-guard                                  -- Manage zt-moon-guard configs and signed HTTPS requests
###       config       value:[ get | set <base64> ]
###       request      value:[ <METHOD> <URL_B64> <TS> <NONCE> <SIG> <INSECURE> [BODY_B64] ]
###
### Example:
###   help
###     sh api.sh -h
###
###   local
###     sh api.sh local status
###     sh api.sh local service start
###     sh api.sh local service stop
###     sh api.sh local peer
###     sh api.sh local firewall A
###     sh api.sh local firewall D
###     sh api.sh local router routing A
###     sh api.sh local router routing D
###     sh api.sh local router main A
###     sh api.sh local router main D
###     sh api.sh local moon orbit yourMoonid
###     sh api.sh local moon deorbit yourMoonid
###     sh api.sh local network list
###     sh api.sh local network leave yourNetworkid (suggest: use command `zerotier-cli leave yourNetworkid`)
###     sh api.sh local network join  yourNetworkid {} (suggest: use command `zerotier-cli join yourNetworkid`)
###
###   central
###     sh api.sh central status
###     sh api.sh central network list
###     sh api.sh central network remove yourNetworkid
###     sh api.sh central network add
###     sh api.sh central network modify yourNetworkid {}
###     sh api.sh central member list yourNetworkid
###     sh api.sh central member remove yourNetworkid memberID
###     sh api.sh central member modify yourNetworkid memberID '{"hidden":false,"config":{"authorized":true}}'
###
###   apiToken
###     sh api.sh apiToken show
###     sh api.sh apiToken update xxxxxxxxx
###
###   dns
###     sh api.sh dns show
###     sh api.sh dns update 1.1.1.1,8.8.8.8
###
###   paused
###     sh api.sh paused network get
###     sh api.sh paused network set W10=
###     sh api.sh paused moon get
###     sh api.sh paused moon set W10=
###
###   moon-guard
###     sh api.sh moon-guard config get
###     sh api.sh moon-guard config set W10=
###     sh api.sh moon-guard request GET <URL_B64> <TS> <NONCE> <SIG> <0|1> [BODY_B64]
###

MODDIR=${0%/*}

if [ -f "/data/adb/ksu/bin/busybox" ]; then
  # busybox KSU
  busybox="/data/adb/ksu/bin/busybox"
elif [ -f "/data/adb/ap/bin/busybox" ]; then
  # busybox APatch
  busybox="/data/adb/ap/bin/busybox"
else
  # busybox Magisk
  busybox="/data/adb/magisk/busybox"
fi

ZTPATH=/data/adb/zerotier
MANUAL=${ZTPATH}/MANUAL

PIDFILE=$ZTPATH/zerotier-one.pid
ZEROTIERD=$MODDIR/zerotier-one
SECRETFILE=$ZTPATH/authtoken.secret
TOKENAUTH=$ZTPATH/TOKENAUTH
TOKEN=$(cat ${SECRETFILE})
apiToken=$(grep -v '^[[:space:]]*$' $TOKENAUTH)
DNSFILE=$ZTPATH/DNS
if [ -f "$DNSFILE" ]; then
  DNS=$(grep -v '^[[:space:]]*$' "$DNSFILE" | tr -d '\r\n')
fi
if [ -n "$DNS" ]; then
  CurlBIN="${MODDIR}/bin/curl -s -A 'ZerotierForKSU' --connect-timeout 10 --max-time 20 --dns-servers ${DNS}"
else
  CurlBIN="${MODDIR}/bin/curl -s -A 'ZerotierForKSU' --connect-timeout 10 --max-time 20"
fi
localAPIBase='http://127.0.0.1:9993'
remoteAPIBase='https://api.zerotier.com/api/v1'
if [ -f "${MODDIR}/bin/cacert.pem" ]; then
  export CURL_CA_BUNDLE="${MODDIR}/bin/cacert.pem"
fi
# =========================== local service ===========================
local_status() {
  res=$($CurlBIN -H "X-ZT1-Auth: $TOKEN" ${localAPIBase}/status 2>/dev/null)
  if [ $? -ne 0 ] || [ -z "$res" ]; then
    echo "{}"
    return 0
  fi
  echo "$res"
}

local_networks() {
  # $1 operation GET/POST/DELETE
  # $2 jsondata {}
  # $3 /networkid
  if [ "$1" = "GET" -o "$1" = "DELETE" ]; then
    $CurlBIN -X $1 -H "X-ZT1-Auth: $TOKEN" ${localAPIBase}/network${3}
  else
    $CurlBIN -X $1 -H "X-ZT1-Auth: $TOKEN" -H "Content-Type:application/json" -d "$2" ${localAPIBase}/network$3
  fi
}

local_peer() {
  $CurlBIN -H "X-ZT1-Auth: $TOKEN" ${localAPIBase}/peer
}
# $1 :A 和 D
local_firewall() {
  if [ "$1" = "A" ]; then
    touch ${ZTPATH}/ALLOW_9993
  elif [ "$1" = "D" ]; then
    rm ${ZTPATH}/ALLOW_9993
  else
    echo "only [A,D]"
    exit 1
  fi
  iptables -$1 INPUT -p udp --dport 9993 -j ACCEPT
  ip6tables -$1 INPUT -p udp --dport 9993 -j ACCEPT
}
# moon action
local_moon() {
  action=$1
  moonid=$2
  if [ "$action" = "orbit" ]; then
    sh ${MODDIR}/zerotier-cli orbit $moonid $moonid
  elif [ "$action" = "deorbit" ]; then
    sh ${MODDIR}/zerotier-cli deorbit $moonid
  else
    echo "Usage: api.sh local moon [orbit|deorbit] <moonid>"
    exit 1
  fi
}

local_router() {
  # Custom routing table ID for ZeroTier routes
  ZT_TABLE_ID=7993
  ZT_RULE_PREF=8000

  if [ "$1" = "routing" ]; then
    # Reference https://yotam.net/posts/network-management-in-android-routing/
    # Reference https://unix.stackexchange.com/questions/424314/changing-default-ip-rule-priority-for-main-table
    # Reference https://github.com/zerotier/ZeroTierOne/issues/1715#issuecomment-1780625754
    #
    # Instead of elevating the main table priority, use a dedicated routing table
    # with only ZeroTier managed routes. This avoids side effects on other apps.
    #
    # Steps:
    #   1. Query joined networks from local API to get interface and managed routes
    #   2. Add/remove routes in custom table (7993)
    #   3. Add/remove ip rule to direct matching traffic to that table

    if [ "$2" = "A" ]; then
      # Fetch joined networks
      networks_json=$($CurlBIN -H "X-ZT1-Auth: $TOKEN" ${localAPIBase}/network)
      if [ -z "$networks_json" ]; then
        echo "Error: failed to query local networks"
        exit 1
      fi
      # Add ip rule to lookup custom ZeroTier routing table
      ip rule add from all lookup ${ZT_TABLE_ID} pref ${ZT_RULE_PREF} 2>/dev/null

      # Extract network IDs using tr to split JSON, then simple awk
      nwids=$(echo "$networks_json" | tr '{}[],' '\n' | $busybox awk -F: '/"nwid"/ { gsub(/"/,"",$2); print $2 }')

      for nwid in $nwids; do
        # Query individual network for clean per-network JSON
        net_json=$($CurlBIN -H "X-ZT1-Auth: $TOKEN" ${localAPIBase}/network/${nwid})

        # Extract portDeviceName
        zt_dev=$(echo "$net_json" | tr '{}[],' '\n' | $busybox awk -F: '/"portDeviceName"/ { gsub(/"/,"",$2); print $2 }')
        if [ -z "$zt_dev" ]; then
          continue
        fi

        # Extract route target and via (gateway) pairs, then add to custom table
        # Extract assigned IP (take the first one)
        zt_ip=$(echo "$net_json" | tr '{}[],' '\n' | $busybox awk -F: '/"assignedAddresses"/ { getline; gsub(/[ \t"]/,"",$1); split($1,a,"/"); print a[1]; exit }')

        # Extract route target and via (gateway) pairs, then add to custom table
        # awk pairs "target" and "via" lines (they are adjacent in the JSON)
        echo "$net_json" | tr '{}[],' '\n' | $busybox awk -F: '
          /"target"/ { gsub(/"/,"",$2); target=$2 }
          /"via"/ { gsub(/"/,"",$2); via=$2; if (target != "") { print target, via; target="" } }
        ' | while read route_target route_via; do
          if [ -n "$route_target" ]; then
            CMD="ip route add table ${ZT_TABLE_ID} ${route_target}"
            if [ -n "$route_via" ] && [ "$route_via" != "null" ]; then
              CMD="$CMD via ${route_via}"
            fi
            CMD="$CMD dev ${zt_dev}"
            if [ -n "$zt_ip" ]; then
              CMD="$CMD src ${zt_ip}"
            fi
            if [ -z "$route_via" ] || [ "$route_via" = "null" ]; then
               CMD="$CMD proto kernel scope link"
            fi
            $CMD 2>/dev/null
            echo "Added route: $CMD"
          fi
        done
      done
    elif [ "$2" = "D" ]; then
      # Flush all routes in the custom ZeroTier routing table
      ip route flush table ${ZT_TABLE_ID} 2>/dev/null
      # Remove the ip rule
      ip rule del from all lookup ${ZT_TABLE_ID} pref ${ZT_RULE_PREF} 2>/dev/null
      echo "Removed ZeroTier routing table and rule"
    else
      echo "only [A,D]"
      exit 1
    fi
  else
    
    # "main" mode: elevate main table priority
    # Reference https://blog.csdn.net/G_Rookie/article/details/109679262
    if [ "$2" = "A" ]; then
      ip rule add from all lookup main pref 9000
    else
      ip rule del from all lookup main pref 9000
    fi
  fi
}
local_service() {
  if [ "$1" = "start" ]; then
    if [ ! -f "${ZTPATH}/state/disable" ];then
      touch ${ZTPATH}/state/disable
    fi
    rm ${ZTPATH}/state/disable
  else
    touch ${ZTPATH}/state/disable
  fi
}

paused_data() {
  kind=$1
  action=$2
  payload=$3
  if [ "$kind" = "network" ]; then
    target_file="${ZTPATH}/paused_networks.json"
  elif [ "$kind" = "moon" ]; then
    target_file="${ZTPATH}/paused_moons.json"
  else
    echo "Usage: api.sh paused [network|moon] [get|set] [base64]" 1>&2
    exit 1
  fi

  if [ "$action" = "get" ]; then
    if [ -f "$target_file" ] && [ -s "$target_file" ]; then
      cat "$target_file"
    else
      echo "[]"
    fi
  elif [ "$action" = "set" ]; then
    if [ -z "$payload" ]; then
      echo "Missing base64 payload" 1>&2
      exit 1
    fi
    mkdir -p "${ZTPATH}"
    tmp_file="${target_file}.tmp"
    printf '%s' "$payload" | $busybox base64 -d > "$tmp_file"
    if [ $? -ne 0 ]; then
      rm -f "$tmp_file"
      echo "Failed to decode base64 payload" 1>&2
      exit 1
    fi
    mv "$tmp_file" "$target_file"
    echo "done"
  else
    echo "Usage: api.sh paused [network|moon] [get|set] [base64]" 1>&2
    exit 1
  fi
}

moon_guard_config() {
  action=$1
  payload=$2
  target_file="${ZTPATH}/moon_guards.json"

  if [ "$action" = "get" ]; then
    if [ -f "$target_file" ] && [ -s "$target_file" ]; then
      cat "$target_file"
    else
      echo "[]"
    fi
  elif [ "$action" = "set" ]; then
    if [ -z "$payload" ]; then
      echo "Missing base64 payload" 1>&2
      exit 1
    fi
    mkdir -p "${ZTPATH}"
    tmp_file="${target_file}.tmp.$$"
    printf '%s' "$payload" | $busybox base64 -d > "$tmp_file"
    if [ $? -ne 0 ]; then
      rm -f "$tmp_file"
      echo "Failed to decode base64 payload" 1>&2
      exit 1
    fi
    chmod 600 "$tmp_file"
    if [ $? -ne 0 ]; then
      rm -f "$tmp_file"
      echo "Failed to set config permissions" 1>&2
      exit 1
    fi
    mv "$tmp_file" "$target_file"
    if [ $? -ne 0 ]; then
      rm -f "$tmp_file"
      echo "Failed to save config file" 1>&2
      exit 1
    fi
    echo "done"
  else
    echo "Usage: api.sh moon-guard config [get|set] [base64]" 1>&2
    exit 1
  fi
}

moon_guard_request() {
  method=$1
  url_b64=$2
  ts=$3
  nonce=$4
  sig=$5
  insecure=$6
  body_b64=$7

  case "$method" in
    GET|POST|PUT|DELETE) ;;
    *)
      echo "Invalid HTTP method" 1>&2
      exit 1
      ;;
  esac

  case "$ts" in
    ''|*[!0-9]*)
      echo "Invalid timestamp" 1>&2
      exit 1
      ;;
  esac

  case "$nonce" in
    ''|*[!A-Za-z0-9_.-]*)
      echo "Invalid nonce" 1>&2
      exit 1
      ;;
  esac

  case "$sig" in
    ''|*[!0-9a-fA-F]*)
      echo "Invalid signature" 1>&2
      exit 1
      ;;
  esac

  if [ "$insecure" != "0" ] && [ "$insecure" != "1" ]; then
    echo "Invalid insecure flag" 1>&2
    exit 1
  fi

  if [ -z "$url_b64" ]; then
    echo "Missing URL payload" 1>&2
    exit 1
  fi

  target_url=$(printf '%s' "$url_b64" | $busybox base64 -d 2>/dev/null)
  if [ $? -ne 0 ] || [ -z "$target_url" ]; then
    echo "Failed to decode URL" 1>&2
    exit 1
  fi

  case "$target_url" in
    *'
'*|*''*)
      echo "Invalid URL" 1>&2
      exit 1
      ;;
    https://*|http://*) ;;
    *)
      echo "Invalid URL scheme" 1>&2
      exit 1
      ;;
  esac

  body_tmp=""
  err_tmp="${ZTPATH}/.mg_err_$$.tmp"
  mkdir -p "${ZTPATH}"

  set -- -sS -A "ZerotierForKSU" --connect-timeout 10 --max-time 30
  if [ -n "$DNS" ]; then
    set -- "$@" --dns-servers "$DNS"
  fi
  if [ "$insecure" = "1" ]; then
    set -- "$@" -k
  fi
  set -- "$@" -X "$method" \
    -H "X-ZT-Timestamp: $ts" \
    -H "X-ZT-Nonce: $nonce" \
    -H "X-ZT-Signature: $sig" \
    -w '\n__HTTP_STATUS__:%{http_code}'

  if [ -n "$body_b64" ]; then
    body_tmp="${ZTPATH}/.mg_req_$$.tmp"
    printf '%s' "$body_b64" | $busybox base64 -d > "$body_tmp"
    if [ $? -ne 0 ]; then
      rm -f "$body_tmp" "$err_tmp"
      echo "Failed to decode request body" 1>&2
      exit 1
    fi
    chmod 600 "$body_tmp"
    set -- "$@" -H "Content-Type: application/json; charset=utf-8" --data-binary "@$body_tmp"
  fi

  resp=$("${MODDIR}/bin/curl" "$@" "$target_url" 2>"$err_tmp")
  rc=$?
  err_msg=""
  if [ -f "$err_tmp" ]; then
    err_msg=$(cat "$err_tmp")
  fi
  rm -f "$err_tmp"
  if [ -n "$body_tmp" ]; then
    rm -f "$body_tmp"
  fi

  if [ "$rc" -ne 0 ]; then
    echo "CURL_ERROR:${rc}:${err_msg}" 1>&2
    exit "$rc"
  fi

  printf '%s' "$resp"
}
# =========================== Central API ===========================
api_networks() {
  # $1 operation GET/POST/DELETE
  # $2 jsondata {}
  # $3 /networkid
  if [ "$1" = "GET" -o "$1" = "DELETE" ]; then
    $CurlBIN -X $1 -H "Authorization: token $apiToken" ${remoteAPIBase}/network${3}
  else
    $CurlBIN -X $1 -H "Content-Type:application/json" -H "Authorization: token $apiToken" -d "$2" ${remoteAPIBase}/network${3}
  fi
}

api_members() {
  # $1 operation GET/POST/DELETE
  # $2 networkid
  # $3 /memberID
  # $4 jsondata {}
  if [ "$1" = "GET" -o "$1" = "DELETE" ]; then
    $CurlBIN -X ${1} -H "Authorization: token $apiToken" ${remoteAPIBase}/network/${2}/member${3}
  else
    $CurlBIN -X $1 -H "Content-Type:application/json" -H "Authorization: token $apiToken" -d "$4" ${remoteAPIBase}/network/${2}/member${3}
  fi
}
remote_status() {
  $CurlBIN -X GET -H "Authorization: token $apiToken" ${remoteAPIBase}/status
}
check_apiToken() {
  if [ ! -f ${TOKENAUTH} -o -z "$apiToken" ]; then
    # 重定向提示内容给webui
    {
      echo "The api token was not found. Use 'api.sh update xxxx' to add it." 1>&2
      exit 1
    }
  fi
}
help() {
  sed -rn 's/^### ?//;T;p;' "$0"
}
check_local_pid() {
  zpid=$(pgrep -f "${MODDIR}/zerotier-one")
  if [ -z "$zpid" ]; then
    echo "{}"
    exit 0
  fi
}
require_local_pid() {
  zpid=$(pgrep -f "${MODDIR}/zerotier-one")
  if [ -z "$zpid" ]; then
    echo "SERVICE_NOT_RUNNING" 1>&2
    exit 1
  fi
}
# =========================== main ===========================
case $1 in
local)
  shift
  case $1 in
  status)
    check_local_pid
    local_status
    ;;
  service)
    shift
    local_service $1
    ;;
  network)
    shift
    action=$1
    networkid=$2
    bodydata=$3
    if [ -z "${bodydata}" ]; then
      bodydata="{}"
    fi
    if [ ! -z "${networkid}" ]; then
      networkid='/'"${networkid}"
    fi
    case $action in
    list)
      check_local_pid
      local_networks "GET" "${bodydata}" ${networkid}
      ;;
    leave)
      require_local_pid
      local_networks "DELETE" "${bodydata}" ${networkid}
      ;;
    join)
      require_local_pid
      local_networks "POST" "${bodydata}" ${networkid}
      ;;
    esac
    ;;
  peer)
    check_local_pid
    local_peer
    ;;
  firewall)
    shift
    local_firewall $1
    ;;
  router)
    shift
    local_router $@
    ;;
  moon)
    require_local_pid
    shift
    local_moon $@
    ;;
  esac
  ;;
central)
  check_apiToken
  shift
  case $1 in
  status)
    remote_status
    ;;
  network)
    shift
    action=$1
    networkid=$2
    bodydata=$3
    if [ -z "${bodydata}" ]; then
      bodydata="{}"
    fi
    if [ ! -z "${networkid}" ]; then
      networkid='/'"${networkid}"
    fi
    case $action in
    list)
      api_networks "GET" "${bodydata}" ${networkid}
      ;;
    remove)
      api_networks "DELETE" "${bodydata}" ${networkid}
      ;;
    add)
      api_networks "POST" "${bodydata}" ""
      ;;
    modify)
      api_networks "POST" "${bodydata}" ${networkid}
      ;;
    esac
    ;;
  member)
    shift
    action=$1
    networkid=$2
    memberID=$3
    bodydata=$4
    if [ -z "${bodydata}" ]; then
      bodydata="{}"
    fi
    if [ ! -z "${memberID}" ]; then
      memberID='/'"${memberID}"
    fi
    case $action in
    list)
      api_members "GET" ${networkid} ${memberID}
      ;;
    remove)
      api_members "DELETE" ${networkid} ${memberID}
      ;;
    modify)
      api_members "POST" ${networkid} ${memberID} "${bodydata}"
      ;;
    esac
    ;;
  esac
  ;;
apiToken)
  shift
  action=$1
  key=$2
  case $action in
  show)
    check_apiToken
    echo "${apiToken}"
    ;;
  update)
    echo "${key}" >${TOKENAUTH}
    echo "done"
    ;;
  esac
  ;;
dns)
  shift
  action=$1
  servers=$2
  case $action in
  show)
    if [ -f "$DNSFILE" ]; then
      cat "$DNSFILE"
    fi
    ;;
  update)
    if [ -z "$servers" ]; then
      rm -f "$DNSFILE"
    else
      echo "$servers" >"$DNSFILE"
    fi
    echo "done"
    ;;
  esac
  ;;
paused)
  shift
  paused_data "$1" "$2" "$3"
  ;;
moon-guard)
  shift
  sub=$1
  shift
  case "$sub" in
  config)
    moon_guard_config "$1" "$2"
    ;;
  request)
    moon_guard_request "$1" "$2" "$3" "$4" "$5" "$6" "$7"
    ;;
  *)
    echo "Usage: api.sh moon-guard [config|request] ..." 1>&2
    exit 1
    ;;
  esac
  ;;
*)
  help
  ;;
esac
