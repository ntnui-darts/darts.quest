<template>
  <h2>Rivals</h2>
  <div v-if="!loading" class="row options">
    <button
      v-for="option in periodOptions"
      :key="option.label"
      :class="{ selected: months === option.months }"
      @click="months = option.months"
    >
      {{ option.label }}
    </button>
  </div>
  <p v-if="loading">Loading..</p>
  <p v-else-if="!rivals.mostPlayed">
    No legs against one other player in this period.
  </p>
  <template v-else>
    <div
      style="
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 8px;
        text-align: center;
      "
    >
      <div v-for="tile in tiles" :key="tile.label">
        <div style="font-size: 0.8em; opacity: 0.7">{{ tile.label }}</div>
        <template v-if="tile.record">
          <button
            style="margin: 0.3em 0; max-width: 100%"
            @click="emit('open', tile.record.id)"
          >
            {{ stringMaxLength(usersStore.getName(tile.record.id), 12) }}
          </button>
          <div style="font-size: 0.9em">
            {{ tile.record.wins }}-{{ tile.record.losses }}
            <span style="opacity: 0.7">
              ({{ Math.round(tile.record.winPercent) }}%)
            </span>
          </div>
        </template>
        <div v-else style="opacity: 0.7; margin: 0.6em 0">None yet</div>
      </div>
    </div>
    <p style="font-size: 0.85em; opacity: 0.7">
      Your record in legs against players, when it is just the two of you. The
      toughest opponent and the favourite victim need at least
      {{ MIN_RIVAL_GAMES }} legs, and the toughest has to be someone you lose
      to. Press a name to see the whole head to head.
    </p>
  </template>
</template>

<script lang="ts" setup>
import {
  getRivalRecords,
  getRivals,
  MIN_RIVAL_GAMES,
  RivalGame,
} from '@/functions/rivals'
import { monthsAgo } from '@/functions/headToHead'
import { stringMaxLength } from '@/functions/string'
import { useUsersStore } from '@/stores/users'
import { supabase } from '@/supabase'
import { computed, onMounted, ref, watch } from 'vue'

const props = defineProps<{ userId: string | undefined }>()
const emit = defineEmits<{ open: [opponentId: string] }>()

const usersStore = useUsersStore()
const games = ref<RivalGame[]>([])
const loading = ref(true)

// The same choices as for the tournaments further down.
const periodOptions: { label: string; months: number | undefined }[] = [
  { label: '3 months', months: 3 },
  { label: '6 months', months: 6 },
  { label: '1 year', months: 12 },
  { label: 'All', months: undefined },
]
const months = ref<number | undefined>(undefined)

const PAGE = 1000

const load = async () => {
  if (!props.userId) return
  loading.value = true
  // Supabase returns at most 1000 rows per request, so read page by page.
  const all: RivalGame[] = []
  for (let from = 0; ; from += PAGE) {
    const response = await supabase
      .from('games')
      .select('result, players, createdAt')
      .contains('players', [props.userId])
      .order('createdAt')
      .range(from, from + PAGE - 1)
    all.push(...(response.data ?? []))
    if ((response.data?.length ?? 0) < PAGE) break
  }
  games.value = all
  loading.value = false
}

onMounted(load)
watch(() => props.userId, load)

const rivals = computed(() =>
  getRivals(
    getRivalRecords(
      games.value,
      props.userId ?? '',
      months.value === undefined ? undefined : monthsAgo(months.value)
    )
  )
)

const tiles = computed(() => [
  { label: 'Toughest opponent', record: rivals.value.toughest },
  { label: 'Favourite victim', record: rivals.value.favourite },
  { label: 'Most played', record: rivals.value.mostPlayed },
])
</script>
