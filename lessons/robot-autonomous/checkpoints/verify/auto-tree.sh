#!/usr/bin/env bash
set -euo pipefail
PROJECT="$1"
source "$(dirname "$0")/_trees.sh"
if [[ ! -f "$TREE" ]]; then
	echo "Can't find deploy/autos/trees/PickupAndScore.xml. Build the tree in the Arbor pane under the name PickupAndScore, and save it."
	exit 1
fi
text="$(strip <"$TREE")"
# Where a pattern first appears in the tree, or nothing if it doesn't.
at() { { grep -oEb "$1" <<<"$text" || true; } | head -1 | cut -d: -f1; }

if ! grep -qE 'main_tree_to_execute="PickupAndScore"' <<<"$text"; then
	echo "PickupAndScore.xml should run the tree called PickupAndScore. Name the tree PickupAndScore in Arbor."
	exit 1
fi
if [[ -z "$(at '<Sequence\b')" ]]; then
	echo "Put the steps under a Sequence: it runs its children one after another."
	exit 1
fi
pickup="$(at '<FollowPath\b[^>]*\btrajectory="ToPickup"')"
score="$(at '<FollowPath\b[^>]*\btrajectory="ToScore"')"
aim="$(at '<SetWantedState\b[^>]*\bstate="AIM"')"
wait="$(at '<IsSystemState\b[^>]*\bstate="AIM"')"
shoot="$(at '<SetWantedState\b[^>]*\bstate="SHOOT"')"
if [[ -z "$pickup" ]]; then
	echo "Drive the first path: a FollowPath with trajectory ToPickup."
	exit 1
fi
if [[ -z "$score" ]]; then
	echo "Drive the second path: a FollowPath with trajectory ToScore."
	exit 1
fi
if [[ -z "$aim" ]]; then
	echo "Turn to face the goal before shooting: a SetWantedState with state AIM."
	exit 1
fi
# Asking is instant, so the tree waits for AIM: Timeout > RetryUntilSuccessful > IsSystemState AIM.
if [[ -z "$wait" ]]; then
	echo "Asking for AIM succeeds at once, before the robot has turned. After it, wait until the robot is in AIM: an IsSystemState with state AIM."
	exit 1
fi
# The wait has to be an IsSystemState AIM inside a RetryUntilSuccessful inside a Timeout. Only the
# nesting is checked, at any depth (a Timeout around a Sequence that holds the retry is fine), and
# any msec or num_attempts value, including a port like {aim_timeout}: whether the robot really
# waits and still shoots is proven by the aimed-before-shot and autos-shoot checkpoints.
# Walk the tags with a stack of the open ones. best: 0 no retry around it, 1 retry but no Timeout
# above the retry, 2 right.
best=0
stack=()
while IFS= read -r line; do
	off="${line%%:*}"
	tag="${line#*:}"
	if [[ "$tag" == "</"* ]]; then
		((${#stack[@]})) && unset "stack[$((${#stack[@]} - 1))]"
		continue
	fi
	[[ "$tag" =~ ^.([A-Za-z_][A-Za-z0-9_.]*) ]] || continue
	name="${BASH_REMATCH[1]}"
	if [[ "$name" == IsSystemState && "$tag" =~ [[:space:]]state=\"AIM\" ]]; then
		timeout=0
		level=0
		for open in "${stack[@]}"; do
			[[ "$open" == Timeout ]] && timeout=1
			if [[ "$open" == RetryUntilSuccessful ]]; then
				((level < 1)) && level=1
				((timeout)) && level=2
			fi
		done
		if ((level > best)); then best=$level; fi
		if ((level == 2)); then
			wait="$off"
			break
		fi
	fi
	if [[ "$tag" != *"/>" ]]; then
		# A Timeout only counts with a time limit on it.
		if [[ "$name" == Timeout && ! "$tag" =~ [[:space:]]msec=\"[^\"]+\" ]]; then name=Timeout-without-msec; fi
		stack+=("$name")
	fi
done < <(grep -oEb '<[^>]+>' <<<"$text")
if ((best == 0)); then
	echo "IsSystemState AIM only checks once. Put it inside a RetryUntilSuccessful with num_attempts -1, so it asks again every tick until the robot is in AIM."
	exit 1
fi
if ((best == 1)); then
	echo "Put the wait for AIM (the RetryUntilSuccessful) inside a Timeout with a msec, so a robot that cannot aim cannot hold up the routine."
	exit 1
fi
if [[ -z "$shoot" ]]; then
	echo "Shoot: a SetWantedState with state SHOOT, after the aim step."
	exit 1
fi
if ! ((pickup < score && score < aim && aim < wait && wait < shoot)); then
	echo "Put the steps in order inside the Sequence: FollowPath ToPickup, FollowPath ToScore, ask for AIM, wait for AIM, then shoot (shooting before the robot is aimed misses)."
	exit 1
fi
# After SHOOT: let the shooter run for a while, then go back to AUTO.
after="${text:$shoot}"
sleep_at="$({ grep -oEb '<Sleep\b[^>]*\bmsec="[^"]+"' <<<"$after" || true; } | head -1 | cut -d: -f1)"
auto_at="$({ grep -oEb '<SetWantedState\b[^>]*\bstate="AUTO"' <<<"$after" || true; } | head -1 | cut -d: -f1)"
if [[ -z "$sleep_at" ]]; then
	echo "SHOOT succeeds as soon as the robot is shooting. Add a Sleep (with a msec) after it, so the shooter has time to shoot."
	exit 1
fi
if [[ -z "$auto_at" ]] || ((auto_at < sleep_at)); then
	echo "End the routine with a SetWantedState AUTO after the Sleep, so the shooter stops."
	exit 1
fi

echo "The tree drives both paths, asks for AIM and waits for it (with a time limit), shoots, then stops."
