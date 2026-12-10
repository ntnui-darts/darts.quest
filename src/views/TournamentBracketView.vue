<template>
  <button id="back" @click="router.push({ name: 'tournament' })">Back</button>

  <template v-if="tournament">
    <h2>Make bracket</h2>
    <p>
      Creates a knockout tournament from the results of
      <b>{{ tournament.name }}</b
      >. The best players are seeded first: all group winners, then the second
      places and so on. Inside a place the players are sorted by win percentage,
      then leg difference per match, then points. Players from the same group
      are kept apart in the first round when that is possible.
    </p>

    <h3>Which tournament?</h3>
    <div class="row">
      <button
        v-for="option in stageOptions"
        :key="option.value"
        style="flex: 1"
        :class="{ primary: stage == option.value }"
        @click="stage = option.value"
      >
        {{ option.label }}
      </button>
    </div>
    <p v-if="stage == 'a'">The players who go through to the A-turnering.</p>
    <p v-else>Everyone who did not go through to the A-turnering.</p>

    <h3>Who goes through to the A-turnering?</h3>
    <div v-if="grouped.groups.length > 1" class="row">
      <button
        style="flex: 1"
        :class="{ primary: mode == 'perGroup' }"
        @click="mode = 'perGroup'"
      >
        Best of each group
      </button>
      <button
        style="flex: 1"
        :class="{ primary: mode == 'overall' }"
        @click="mode = 'overall'"
      >
        Best overall
      </button>
    </div>
    <label for="count">
      {{
        effectiveMode == 'perGroup'
          ? 'Players from each group'
          : 'Number of players'
      }}
    </label>
    <input
      id="count"
      type="number"
      :min="1"
      :max="maxCount"
      :value="count"
      @input="onCount"
    />
    <p>
      {{ split.qualified.length }} go to the A-turnering,
      {{ split.rest.length }} to the B-turnering.
    </p>

    <template v-if="stage == 'b'">
      <h3>Players who were not in the round robin</h3>
      <p>They are seeded after everyone from the round robin.</p>
      <PlayerSelection
        v-model:players="extras"
        :hide-title="true"
        :disable-auto="true"
        :disable-custom="true"
        :disable-drag="true"
      ></PlayerSelection>
    </template>

    <label for="bracketName">Tournament Name</label>
    <input
      id="bracketName"
      :value="name"
      @input="
        (e) => {
          name = (e.target as HTMLInputElement).value
          nameEdited = true
        }
      "
    />

    <label for="bracketSets">Sets Per Match (First to ..)</label>
    <div class="row">
      <input
        v-for="(value, i) in setsPerMatch"
        id="bracketSets"
        :key="i"
        style="min-width: 16px; flex: 1"
        type="number"
        :min="1"
        :max="1000"
        :value="value"
        @input="
          (e) => {
            setsPerMatch[i] = (e.target as HTMLInputElement).valueAsNumber || 1
          }
        "
      />
    </div>
    <label for="bracketLegs">Legs Per Set (First to ..)</label>
    <div class="row">
      <input
        v-for="(value, i) in legsPerSet"
        id="bracketLegs"
        :key="i"
        style="min-width: 16px; flex: 1"
        type="number"
        :min="1"
        :max="1000"
        :value="value"
        @input="
          (e) => {
            legsPerSet[i] = (e.target as HTMLInputElement).valueAsNumber || 1
          }
        "
      />
    </div>

    <h3>Seeding</h3>
    <div v-for="(seed, i) in seeds" :key="seed.id">
      #{{ i + 1 }} {{ usersStore.getName(seed.id) }}
      <span style="opacity: 0.6">{{ seedNote(seed) }}</span>
    </div>

    <template v-if="pairings.length">
      <h3>First round</h3>
      <div v-for="(pairing, i) in pairings" :key="i">
        <template v-if="pairing.b">
          {{ pairing.a }} vs {{ pairing.b }}
          <span v-if="pairing.rematch">⚠️ same group</span>
        </template>
        <template v-else>{{ pairing.a }} (bye)</template>
      </div>
    </template>

    <br />
    <button
      :class="{ primary: canCreate, shadow: true }"
      :disabled="!canCreate"
      @click="onCreate"
    >
      Create tournament
    </button>
    <br />
    <br />
  </template>
</template>

<script lang="ts" setup>
import PlayerSelection, {
  UserCurrentInfo,
} from '@/components/PlayerSelection.vue'
import {
  firstRoundPairings,
  getGroupedRoundRobinState,
  GroupedRoundRobinState,
  groupLabel,
  parseGroupCount,
} from '@/functions/tournament'
import {
  Qualification,
  rankRoundRobin,
  SeededPlayer,
  seedBracket,
  splitQualified,
} from '@/functions/tournamentBracket'
import {
  suggestTournamentName,
  TournamentStage,
} from '@/functions/tournamentName'
import { router } from '@/router'
import { useLoadingStore } from '@/stores/loading'
import {
  tournamentNumberOfRounds,
  useTournamentStore,
} from '@/stores/tournament'
import { useUsersStore } from '@/stores/users'
import { supabase } from '@/supabase'
import { nanoid } from 'nanoid'
import { computed, onMounted, ref, watch } from 'vue'

const tournamentStore = useTournamentStore()
const usersStore = useUsersStore()

const tournament = computed(() => tournamentStore.currentTournament)

const games = ref<{ result: string[]; createdAt: string; players: string[] }[]>(
  []
)

const stageOptions: { value: 'a' | 'b'; label: string }[] = [
  { value: 'a', label: 'A-turnering' },
  { value: 'b', label: 'B-turnering' },
]
const stage = ref<'a' | 'b'>('a')
const mode = ref<Qualification['mode']>('perGroup')
const count = ref(1)
const extras = ref<UserCurrentInfo[]>([])
const name = ref('')
const nameEdited = ref(false)
const setsPerMatch = ref<number[]>([1])
const legsPerSet = ref<number[]>([1])

onMounted(async () => {
  const t = tournament.value
  if (!t) {
    router.push({ name: 'tournament-lobby' })
    return
  }
  name.value = suggestTournamentName(stage.value, new Date())
  // Start from the settings of the round robin.
  setsPerMatch.value = [t.setsPerMatchArray?.at(0) ?? 1]
  legsPerSet.value = [t.legsPerSetArray?.at(0) ?? 1]

  useLoadingStore().loading = true
  const response = await supabase
    .from('games')
    .select('result, createdAt, players')
    .eq('tournamentId', t.id)
  games.value = response.data ?? []
  useLoadingStore().loading = false
})

const grouped = computed<GroupedRoundRobinState>(() => {
  const t = tournament.value
  if (!t) return { groups: [], finished: false }
  return getGroupedRoundRobinState(
    t.players,
    parseGroupCount(t.type),
    games.value,
    t.legsPerSetArray,
    t.setsPerMatchArray
  )
})

const ranked = computed(() => rankRoundRobin(grouped.value))

// One group only has "best overall".
const effectiveMode = computed<Qualification['mode']>(() =>
  grouped.value.groups.length > 1 ? mode.value : 'overall'
)

const maxCount = computed(() =>
  effectiveMode.value == 'perGroup'
    ? Math.max(1, ...grouped.value.groups.map((g) => g.standings.length))
    : Math.max(1, ranked.value.length)
)

const onCount = (e: Event) => {
  const value = (e.target as HTMLInputElement).valueAsNumber
  count.value = Number.isFinite(value)
    ? Math.min(maxCount.value, Math.max(1, Math.round(value)))
    : 1
}

watch(maxCount, (max) => {
  if (count.value > max) count.value = max
})

const split = computed(() =>
  splitQualified(ranked.value, {
    mode: effectiveMode.value,
    count: count.value,
  })
)

const seeds = computed<SeededPlayer[]>(() => {
  const chosen = stage.value == 'a' ? split.value.qualified : split.value.rest
  const lateIds =
    stage.value == 'b'
      ? extras.value
          .map((p) => p.id)
          .filter((id) => !tournament.value?.players.includes(id))
      : []
  return seedBracket(chosen, lateIds)
})

const seedNote = (seed: SeededPlayer) =>
  seed.group === undefined
    ? '(late)'
    : `(${groupLabel(seed.group)}, place ${seed.rank + 1})`

const pairings = computed(() => {
  const list = seeds.value
  if (list.length < 2) return []
  const byId = new Map(list.map((s) => [s.id, s]))
  const label = (id: string | undefined) =>
    id === undefined
      ? undefined
      : `#${list.findIndex((s) => s.id == id) + 1} ${usersStore.getName(id)}`
  return firstRoundPairings(
    list.map((s) => s.id),
    'elimination-seeded'
  ).map(([a, b]) => {
    const first = a ?? b
    const second = a === undefined ? undefined : b
    const x = first === undefined ? undefined : byId.get(first)
    const y = second === undefined ? undefined : byId.get(second)
    return {
      a: label(first),
      b: label(second),
      rematch: !!x && !!y && x.group !== undefined && x.group === y.group,
    }
  })
})

watch(stage, (value: TournamentStage) => {
  if (!nameEdited.value) {
    name.value = suggestTournamentName(value, new Date())
  }
})

const rounds = computed(() => tournamentNumberOfRounds(seeds.value.length))

const fit = (values: number[], length: number) => {
  const result = values.slice(0, length)
  while (result.length < length) result.push(result.at(-1) ?? 1)
  return result
}

watch(
  rounds,
  (n) => {
    setsPerMatch.value = fit(setsPerMatch.value, n)
    legsPerSet.value = fit(legsPerSet.value, n)
  },
  { immediate: true }
)

const canCreate = computed(
  () =>
    !!tournament.value &&
    !!usersStore.getCurrentUser &&
    seeds.value.length >= 2 &&
    name.value.trim().length > 0
)

const onCreate = async () => {
  const t = tournament.value
  const user = usersStore.getCurrentUser
  if (!t || !user || !canCreate.value) return

  await supabase.from('tournaments').insert({
    id: nanoid(),
    type: 'elimination-seeded',
    name: name.value.trim(),
    userId: user.id,
    players: seeds.value.map((s) => s.id),
    gameType: t.gameType,
    gameTypeAttributes: t.gameTypeAttributes,
    legsPerSetArray: fit(legsPerSet.value, rounds.value),
    setsPerMatchArray: fit(setsPerMatch.value, rounds.value),
  })

  router.push({ name: 'tournament-lobby' })
}
</script>
