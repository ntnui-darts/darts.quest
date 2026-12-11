<template>
  <h2>Head to head</h2>
  <div class="row">
    <button style="flex: 1" @click="pick('a')">
      {{ a ? usersStore.getName(a) : 'Pick player' }}
    </button>
    <div style="align-self: center">vs</div>
    <button style="flex: 1" @click="pick('b')">
      {{ b ? usersStore.getName(b) : 'Pick player' }}
    </button>
  </div>

  <p v-if="!a || !b">Pick two players to compare them.</p>
  <p v-else-if="a == b">Pick two different players.</p>
  <p v-else-if="loading">Loading..</p>
  <template v-else>
    <p v-if="allTypes.length == 0">
      {{ usersStore.getName(a) }} and {{ usersStore.getName(b) }} have not
      played each other, just the two of them.
    </p>
    <template v-else>
      <div
        v-if="allTypes.length > 1"
        class="row options"
        style="overflow: auto"
      >
        <button
          :class="{ selected: type === undefined }"
          @click="type = undefined"
        >
          All
        </button>
        <button
          v-for="t in allTypes"
          :key="t"
          :class="{ selected: type == t }"
          @click="type = t"
        >
          {{ typeName(t) }}
        </button>
      </div>

      <div class="row options" style="overflow: auto">
        <button
          v-for="option in periodOptions"
          :key="option.label"
          :class="{ selected: months === option.months }"
          @click="months = option.months"
        >
          {{ option.label }}
        </button>
      </div>

      <p v-if="record.games.length == 0">
        No legs between them in this period.
      </p>
      <template v-else>
        <div
          style="
            display: flex;
            justify-content: space-around;
            align-items: baseline;
            font-size: 2.5em;
            margin: 0.5em 0;
          "
        >
          <span
            :style="{ fontWeight: record.aWins >= record.bWins ? 'bold' : '' }"
          >
            {{ record.aWins }}
          </span>
          <span style="font-size: 0.4em; opacity: 0.6">legs won</span>
          <span
            :style="{ fontWeight: record.bWins >= record.aWins ? 'bold' : '' }"
          >
            {{ record.bWins }}
          </span>
        </div>
        <div
          style="
            display: flex;
            height: 8px;
            border-radius: 4px;
            overflow: hidden;
          "
        >
          <div
            :style="{ flex: record.aWins, background: 'var(--c-green)' }"
          ></div>
          <div
            :style="{ flex: record.bWins, background: 'var(--c-red)' }"
          ></div>
        </div>
        <p>
          {{ record.games.length }} legs played, first
          {{ new Date(record.games[0].createdAt).toLocaleDateString() }}, latest
          {{ new Date(record.games.at(-1)!.createdAt).toLocaleDateString() }}.
          <template v-if="record.streak && record.streak.length > 1">
            {{ usersStore.getName(record.streak.winner == 'a' ? a : b) }} has
            won the last {{ record.streak.length }}.
          </template>
        </p>

        <h3>Latest legs</h3>
        <div style="display: flex; gap: 6px; flex-wrap: wrap">
          <span
            v-for="(winner, i) in record.form"
            :key="i"
            :title="usersStore.getName(winner == 'a' ? a : b)"
            :style="{
              width: '1.8em',
              height: '1.8em',
              lineHeight: '1.8em',
              textAlign: 'center',
              borderRadius: '50%',
              background: winner == 'a' ? 'var(--c-green)' : 'var(--c-red)',
            }"
          >
            {{ winner == 'a' ? initial(a) : initial(b) }}
          </span>
        </div>
        <p style="opacity: 0.6">Newest first.</p>

        <template v-if="type === undefined && record.byType.length > 1">
          <h3>Per game type</h3>
          <table style="width: 100%; text-align: center">
            <tbody>
              <tr v-for="row in record.byType" :key="row.type">
                <td style="text-align: left">{{ typeName(row.type) }}</td>
                <td>{{ row.aWins }}</td>
                <td>-</td>
                <td>{{ row.bWins }}</td>
              </tr>
            </tbody>
          </table>
        </template>

        <template v-if="x01Rows.length">
          <h3>X01 in these legs</h3>
          <table style="width: 100%; text-align: center">
            <thead>
              <tr>
                <th style="text-align: left"></th>
                <th>{{ stringMaxLength(usersStore.getName(a), 10) }}</th>
                <th>{{ stringMaxLength(usersStore.getName(b), 10) }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in x01Rows" :key="row.label">
                <td style="text-align: left">{{ row.label }}</td>
                <td :style="{ fontWeight: row.best == 'a' ? 'bold' : '' }">
                  {{ row.a }}
                </td>
                <td :style="{ fontWeight: row.best == 'b' ? 'bold' : '' }">
                  {{ row.b }}
                </td>
              </tr>
            </tbody>
          </table>
        </template>

        <template v-if="record.tournaments.length">
          <h3>Tournaments</h3>
          <table style="width: 100%; text-align: center">
            <tbody>
              <tr
                v-for="meeting in record.tournaments"
                :key="meeting.tournamentId"
              >
                <td style="text-align: left">
                  {{
                    tournamentNames.get(meeting.tournamentId) ?? 'Tournament'
                  }}
                  <span style="opacity: 0.6">
                    {{ new Date(meeting.date).toLocaleDateString() }}
                  </span>
                </td>
                <td>{{ meeting.aWins }}</td>
                <td>-</td>
                <td>{{ meeting.bWins }}</td>
              </tr>
            </tbody>
          </table>
          <p style="opacity: 0.6">Legs won in each tournament.</p>
        </template>
      </template>
    </template>
  </template>
</template>

<script lang="ts" setup>
import {
  getHeadToHead,
  H2HGame,
  monthsAgo,
  typesBetween,
} from '@/functions/headToHead'
import { stringMaxLength } from '@/functions/string'
import {
  getPlayerStats,
  PlayerStats,
  StatsLeg,
} from '@/functions/tournamentStats'
import { GameType, GameTypeNames } from '@/games/games'
import { useModalStore } from '@/stores/modal'
import { useUsersStore } from '@/stores/users'
import { supabase } from '@/supabase'
import { computed, onMounted, ref, watch } from 'vue'
import PlayerSearch from './PlayerSearch.vue'

// An opponent to start with, chosen on the personal tab.
const props = defineProps<{ opponent?: string }>()

const usersStore = useUsersStore()

const a = ref<string | undefined>(undefined)
const b = ref<string | undefined>(undefined)
const type = ref<string | undefined>(undefined)

// The same choices as for the tournaments on the personal page.
const periodOptions: { label: string; months: number | undefined }[] = [
  { label: '3 months', months: 3 },
  { label: '6 months', months: 6 },
  { label: '1 year', months: 12 },
  { label: 'All', months: undefined },
]
const months = ref<number | undefined>(undefined)
const loading = ref(false)

const games = ref<H2HGame[]>([])
const legs = ref<(StatsLeg & { gameId: string })[]>([])
const tournamentNames = ref(new Map<string, string>())

onMounted(() => {
  a.value = usersStore.getCurrentUser?.id
  b.value = props.opponent
})

const typeName = (t: string) => GameTypeNames[t as GameType] ?? t
const initial = (id: string | undefined) =>
  usersStore.getName(id).slice(0, 1).toUpperCase()

const pick = (side: 'a' | 'b') => {
  useModalStore().push(
    PlayerSearch,
    { selectedUsers: [], disableCustom: true },
    {
      select: (user: { id: string }) => {
        if (side == 'a') a.value = user.id
        else b.value = user.id
        useModalStore().pop()
      },
    }
  )
}

const CHUNK = 50
let request = 0

const load = async () => {
  if (!a.value || !b.value || a.value == b.value) return
  const current = ++request
  loading.value = true

  const response = await supabase
    .from('games')
    .select('id, createdAt, result, players, type, tournamentId')
    .contains('players', [a.value, b.value])
  const loaded = (response.data ?? []) as H2HGame[]

  // Legs for the x01 averages, in chunks to keep the request short.
  const x01Ids = loaded.filter((g) => g.type == 'x01').map((g) => g.id)
  const loadedLegs: typeof legs.value = []
  for (let i = 0; i < x01Ids.length; i += CHUNK) {
    const legResponse = await supabase
      .from('legs')
      .select('gameId, userId, finish, type, typeAttributes, visits')
      .in('gameId', x01Ids.slice(i, i + CHUNK))
    loadedLegs.push(
      ...((legResponse.data ?? []) as unknown as typeof legs.value)
    )
  }

  const tournamentIds = [
    ...new Set(loaded.flatMap((g) => (g.tournamentId ? [g.tournamentId] : []))),
  ]
  const names = new Map<string, string>()
  for (let i = 0; i < tournamentIds.length; i += CHUNK) {
    const nameResponse = await supabase
      .from('tournaments')
      .select('id, name')
      .in('id', tournamentIds.slice(i, i + CHUNK))
    for (const row of nameResponse.data ?? []) {
      if (row.name) names.set(row.id, row.name)
    }
  }

  // Ignore the answer if the players were changed in the meantime.
  if (current != request) return
  games.value = loaded
  legs.value = loadedLegs
  tournamentNames.value = names
  loading.value = false
}

watch([a, b], () => {
  type.value = undefined
  load()
})
onMounted(load)

const allTypes = computed(() =>
  a.value && b.value ? typesBetween(games.value, a.value, b.value) : []
)

const record = computed(() =>
  getHeadToHead(
    games.value,
    a.value ?? '',
    b.value ?? '',
    type.value,
    months.value === undefined ? undefined : monthsAgo(months.value)
  )
)

const x01Stats = computed<PlayerStats[]>(() => {
  if (!a.value || !b.value) return []
  const ids = new Set(
    record.value.games.filter((g) => g.type == 'x01').map((g) => g.id)
  )
  return getPlayerStats(
    [a.value, b.value],
    legs.value.filter((leg) => ids.has(leg.gameId))
  )
})

type Row = { label: string; a: string; b: string; best?: 'a' | 'b' }

const x01Rows = computed<Row[]>(() => {
  const [first, second] = x01Stats.value
  if (!first || !second || first.legs + second.legs == 0) return []

  // `higher` decides which side is the best one. Equal values have no best.
  const row = (
    label: string,
    x: number,
    y: number,
    format: (n: number) => string = String
  ): Row => ({
    label,
    a: format(x),
    b: format(y),
    best: x == y ? undefined : x > y ? 'a' : 'b',
  })
  const one = (n: number) => n.toFixed(1)

  return [
    row('Average', first.average, second.average, one),
    row('Highest visit', first.highestVisit, second.highestVisit),
    row('100+ visits', first.highVisits, second.highVisits),
    row('140+ visits', first.higherVisits, second.higherVisits),
    row(
      'Highest checkout',
      first.highCheckouts.at(0) ?? 0,
      second.highCheckouts.at(0) ?? 0
    ),
    row(
      'Legs in 24 darts or fewer',
      first.fastLegs.length,
      second.fastLegs.length
    ),
  ]
})
</script>
