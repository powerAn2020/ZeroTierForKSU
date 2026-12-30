#!/system/bin/sh

###
### ZeroTier for KSU - zerotier.sh
###
### Usage:
###   zerotier.sh options
###
### Options:
###   -h                                         -- Show this message.
###   start                                      -- Start Zerotier Service
###   restart                                    -- Retart Zerotier Service
###   stop                                       -- Stop Zerotier Service
###   status                                     -- Show Node Status
###   token                                      -- Show Local Service Token
###   apiToken                                   -- Show Remote Service apiToken
###   inotifyd                                   -- Start inotifyd Service
###   switch   [ main,dev ]                      -- Switch module version
###
### Example:
###   help
###     sh zerotier.sh -h
###     sh zerotier.sh start
###     sh zerotier.sh restart
###     sh zerotier.sh stop
###     sh zerotier.sh status
###     sh zerotier.sh token
###     sh zerotier.sh apiToken
###     sh zerotier.sh inotifyd
###     sh zerotier.sh switch dev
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
CHANNEL_FILE=${ZTPATH}/CHANNEL
MANUAL=${ZTPATH}/MANUAL
ALLOW_9993=${ZTPATH}/ALLOW_9993
KEEP_ON_UNINSTALL=${ZTPATH}/KEEP_ON_UNINSTALL
ROUTER_RULE_NEW=${ZTPATH}/ROUTER_RULE_NEW
PIDFILE=$ZTPATH/zerotier-one.pid
ZEROTIERD=$MODDIR/zerotier-one
SECRETFILE=$ZTPATH/authtoken.secret
current_time=$(date +"%I:%M %P")

start_inotifyd() {
  PIDs=$(pgrep -f inotifyd)
  for PID in "${PIDs[@]}"; do
    if grep -q "zerotier.inotify" "/proc/$PID/cmdline"; then
      kill -9 "$PID"
    fi
  done
  echo "inotifyd ${ZTPATH}/state"
  sed -Ei "s/^description=(\[.*][[:space:]]*)?/description=[ $current_time | inotifyd is running ] /g" $MODDIR/module.prop
  inotifyd "${MODDIR}/zerotier.inotify" "${ZTPATH}/state" >>/dev/null 2>&1 &
}

stop_service() {
  zpid=$(pgrep -f "${MODDIR}/zerotier-one")
  if [ -z $zpid ]; then
    echo "service is stop"
  else
    kill $zpid
  fi
  if [ ! -f "${ALLOW_9993}" ]; then
    # set firewall
    sh ${MODDIR}/api.sh local firewall D
  fi
  sed -Ei "s/^description=(\[.*][[:space:]]*)?/description=[ $current_time | ❌ service is stop ] /g" $MODDIR/module.prop

  if [ ! -f ${ROUTER_RULE_NEW} ]; then
    sh ${MODDIR}/api.sh local router main D
  else
    sh ${MODDIR}/api.sh local router routing D
  fi
  # /data/adb/ksu/bin/ksud module disable ZeroTierForKSU
  echo done.
}
status_service() {
  zpid=$(pgrep -f "${MODDIR}/zerotier-one")
  uninstallKeep=true
  if [ ! -f "${KEEP_ON_UNINSTALL}" ]; then
    uninstallKeep=false
  fi
  autoStart=false
  if [ ! -f "${MANUAL}" ]; then
    autoStart=true
  fi

  routerRuleNew=1
  if [ -f ${ROUTER_RULE_NEW} ]; then
    routerRuleNew=0
  fi
  firewall=true
  if [ ! -f "${ALLOW_9993}" ]; then
    firewall=false
  fi
  cliStatus=$(sh ${MODDIR}/zerotier-cli status)
  if [ $? != 0 ]; then
    cliStatus=''
  fi
  apiToken=$(get_apiToken)
  if [ $? != 0 ]; then
    apiToken=''
  fi
  branch=$(get_branch)
  if [ $? != 0 ]; then
    branch=''
  fi
  dns=''
  if [ -f "${ZTPATH}/DNS" ]; then
    dns=$(grep -v '^[[:space:]]*$' "${ZTPATH}/DNS" | tr -d '\r\n')
  fi
  data="{\"enable\": \"$zpid\", \"branch\": \"$branch\", \"firewall\": $firewall, \"autoStart\": $autoStart, \"apiToken\": \"$apiToken\", \"dns\": \"$dns\", \"uninstallKeep\": $uninstallKeep, \"routerRuleNew\": $routerRuleNew, \"cliStatus\": \"$cliStatus\"}"
  echo $data
}
start_service() {
  zpid=$(pgrep -f "${MODDIR}/zerotier-one")
  if [ -z $zpid ]; then
    if [ -f "${ALLOW_9993}" ]; then
      # set firewall
      sh ${MODDIR}/api.sh local firewall A
    fi
    # Start ZEROTIERD
    echo "starting $ZEROTIERD... \c"
    if [ -f ${ZTPATH}/state/disable ]; then
      rm ${ZTPATH}/state/disable
    fi
    $ZEROTIERD -d $ZTPATH 2>&1 >$ZTPATH/error.log
    zt_rc=$?
    if [ $zt_rc -ne 0 ]; then
      echo "$0: Error ${zt_rc} starting ${ZEROTIERD}... bailing."
      exit $zt_rc
    fi
    sed -Ei "s/^description=(\[.*][[:space:]]*)?/description=[ $current_time | ✔︎ service is running ] /g" $MODDIR/module.prop
    if [ ! -f ${ROUTER_RULE_NEW} ]; then
      sh ${MODDIR}/api.sh local router main A
    else
      sh ${MODDIR}/api.sh local router routing A
    fi
  else
    echo "service is running,pid:$zpid"
  fi
  # /data/adb/ksu/bin/ksud module enable ZeroTierForKSU
  echo done.
}
get_token() {
  echo "$(cat ${SECRETFILE})"
}
get_apiToken() {
  apiToken=$(grep -v '^[[:space:]]*$' $ZTPATH/TOKENAUTH)
  if [ -f $ZTPATH/TOKENAUTH -a -n "$apiToken" ]; then
    echo $apiToken
  else
    {
      echo "The api token was not found. Use 'api.sh update xxxx' to add it." 1>&2
      exit 1
    }
  fi
}
switch_brach(){
  version=$1
  if [ "$version" != "main" ] && [ "$version" != "dev" ]; then
    echo "Usage: zerotier.sh switch [main|dev]" 1>&2
    exit 1
  fi

  mkdir -p "${ZTPATH}"
  printf '%s\n' "$version" > "${CHANNEL_FILE}"

  arch=""
  if [ -f "${MODDIR}/module.prop" ]; then
    arch=$(sed -n 's/^arch=//p' "${MODDIR}/module.prop" | tr -d '\r\n')
  fi
  if [ -z "$arch" ]; then
    case "$(uname -m)" in
      aarch64*|arm64*) arch="arm64" ;;
      *) arch="arm" ;;
    esac
  fi

  if [ "$version" = "main" ]; then
    target_url="https://raw.githubusercontent.com/powerAn2020/ZeroTierOneForKSU/main/update_${arch}.json"
  else
    target_url="https://raw.githubusercontent.com/powerAn2020/ZeroTierOneForKSU/dev/update_${arch}_dev.json"
  fi

  if [ -f "${MODDIR}/module.prop" ]; then
    if grep -q '^updateJson=' "${MODDIR}/module.prop"; then
      sed -i "s|^updateJson=.*|updateJson=${target_url}|" "${MODDIR}/module.prop"
    else
      printf '\nupdateJson=%s\n' "${target_url}" >> "${MODDIR}/module.prop"
    fi
    if ! grep -q '^arch=' "${MODDIR}/module.prop"; then
      printf 'arch=%s\n' "${arch}" >> "${MODDIR}/module.prop"
    fi
  fi
}
get_branch(){
  if [ -f "${CHANNEL_FILE}" ]; then
    saved=$(tr -d ' \t\r\n' < "${CHANNEL_FILE}")
    if [ "$saved" = "main" ] || [ "$saved" = "dev" ]; then
      echo "$saved"
      return 0
    fi
  fi
  if [ -f "${MODDIR}/module.prop" ]; then
    update_url=$(sed -n 's/^updateJson=//p' "${MODDIR}/module.prop" | tr -d '\r\n')
    case "$update_url" in
      *_dev.json*|*/dev/*) echo "dev"; return 0 ;;
    esac
  fi
  echo "main"
}

help() {
  sed -rn 's/^### ?//;T;p;' "$0"
}

case $1 in
start)
  start_service
  ;;
stop)
  stop_service
  ;;
restart)
  stop_service
  start_service
  ;;
status)
  status_service
  ;;
token)
  get_token
  ;;
apiToken)
  get_apiToken
  ;;
inotifyd)
  start_inotifyd
  ;;
switch)
  shift
  switch_brach $1
  ;;
*)
  help
  ;;
esac
