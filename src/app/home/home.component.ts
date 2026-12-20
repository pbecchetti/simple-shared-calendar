import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Auth, user } from '@angular/fire/auth';
import { Router, RouterLink } from '@angular/router';
import { FirestoreError } from 'firebase/firestore';
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  addMonths,
  subMonths,
  format,
  isSameMonth,
  isToday,
  parseISO,
} from 'date-fns';
import { fr } from 'date-fns/locale';
import { UnavailabilityService } from '../core/services/unavailability.service';
import { Group, GroupService, isGroupAdmin } from '../core/services/group.service';
import { UserService } from '../core/services/user.service';
import { GroupStore } from '../core/services/group-store.service';
import { PageHeaderComponent } from '../layout/page-header.component';
import { dayStatus, unavailableMembersByDay } from './group-availability';

/** mine: each member edits their own days · group: admins see everyone's unavailabilities */
type CalendarMode = 'mine' | 'group';

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

@Component({
  selector: 'app-home',
  imports: [PageHeaderComponent, RouterLink],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
  standalone: true,
})
export class HomeComponent {
  groupId = input.required<string>();

  private auth = inject(Auth);
  private unavailabilityService = inject(UnavailabilityService);
  private groupService = inject(GroupService);
  private userService = inject(UserService);
  private store = inject(GroupStore);
  private router = inject(Router);
  private currentUser = toSignal(user(this.auth), { initialValue: undefined });

  protected group = signal<Group | null>(null);
  protected bannerSrc = signal<string | null>(null);
  groupName = computed(() => this.group()?.name ?? '');
  isAdmin = computed(() => {
    const group = this.group();
    return !!group && isGroupAdmin(group, this.currentUser()?.uid);
  });

  private selectedMode = signal<CalendarMode>('mine');
  /** Plain members always stay on their own calendar. */
  mode = computed<CalendarMode>(() => (this.isAdmin() ? this.selectedMode() : 'mine'));

  currentMonth = signal(new Date());
  monthLabel = computed(() => capitalize(format(this.currentMonth(), 'MMMM yyyy', { locale: fr })));
  private gridStart = computed(() =>
    startOfWeek(startOfMonth(this.currentMonth()), { weekStartsOn: 1 }),
  );
  private gridEnd = computed(() => endOfWeek(endOfMonth(this.currentMonth()), { weekStartsOn: 1 }));

  private myUnavailableDates = signal<Set<string>>(new Set());
  private groupUnavailability = signal<Map<string, string[]>>(new Map());
  private memberNames = signal<Map<string, string>>(new Map());
  groupLoading = signal(false);
  selectedDate = signal<string | null>(null);
  leaving = signal(false);
  confirmingLeave = signal(false);
  actionError = signal('');

  memberCount = computed(() => this.group()?.memberIds.length ?? 0);
  threshold = computed(() => this.group()?.unavailabilityThreshold ?? 1);

  subtitle = computed(() =>
    this.mode() === 'group'
      ? 'Clique sur un jour pour voir qui est indisponible'
      : 'Clique sur un jour pour te marquer indisponible',
  );

  daysInGrid = computed(() => {
    const myDates = this.myUnavailableDates();
    const groupDays = this.groupUnavailability();
    const threshold = this.threshold();

    const days = [];
    for (let day = this.gridStart(); day <= this.gridEnd(); day = addDays(day, 1)) {
      const dateStr = format(day, 'yyyy-MM-dd');
      const unavailableCount = groupDays.get(dateStr)?.length ?? 0;
      days.push({
        dateStr,
        dayNumber: format(day, 'd'),
        isCurrentMonth: isSameMonth(day, this.currentMonth()),
        isToday: isToday(day),
        isUnavailable: myDates.has(dateStr),
        unavailableCount,
        status: dayStatus(unavailableCount, threshold),
      });
    }
    return days;
  });

  selectedDay = computed(() => {
    const dateStr = this.selectedDate();
    const group = this.group();
    if (!dateStr || !group) {
      return null;
    }
    const names = this.memberNames();
    const nameOf = (id: string) => names.get(id) ?? '…';
    const unavailableIds = this.groupUnavailability().get(dateStr) ?? [];
    return {
      label: capitalize(format(parseISO(dateStr), 'EEEE d MMMM', { locale: fr })),
      status: dayStatus(unavailableIds.length, this.threshold()),
      unavailable: unavailableIds.map(nameOf).sort(),
      available: group.memberIds
        .filter((id) => !unavailableIds.includes(id))
        .map(nameOf)
        .sort(),
    };
  });

  private loadRequest = 0;

  constructor() {
    effect(() => {
      const uid = this.currentUser()?.uid;
      const groupId = this.groupId();
      if (!uid) {
        return;
      }
      this.unavailabilityService
        .getUnavailableDatesForUser(groupId, uid)
        .then((dates) => this.myUnavailableDates.set(new Set(dates)));
    });

    effect(() => {
      const groupId = this.groupId();
      this.selectedMode.set('mine');
      this.selectedDate.set(null);
      this.bannerSrc.set(null);
      this.groupService
        .getGroup(groupId)
        .then((group) => {
          if (this.groupId() !== groupId) {
            return;
          }
          this.group.set(group);
          this.groupService
            .getBannerSrc(group)
            .then((src) => {
              if (this.group()?.id === group.id) {
                this.bannerSrc.set(src);
              }
            })
            .catch((error: unknown) => console.error('banner load failed', error));
        })
        .catch((error: unknown) => {
          console.error('group load failed', error);
          // Not a member (or the group no longer exists): only members can read a group.
          // Other errors (network…) keep the page; a group left meanwhile is ignored.
          const denied = error instanceof FirestoreError && error.code === 'permission-denied';
          if (denied && this.groupId() === groupId) {
            void this.router.navigateByUrl('/groups');
          }
        });
    });

    // Admins: member names, loaded once per group.
    effect(() => {
      const group = this.group();
      if (!group || !this.isAdmin()) {
        return;
      }
      this.userService
        .getProfiles(group.memberIds)
        .then((profiles) => this.memberNames.set(new Map(profiles.map((p) => [p.id, p.name]))));
    });

    // Admins in group mode: everyone's unavailabilities for the displayed weeks.
    effect(() => {
      const group = this.group();
      if (!group || this.mode() !== 'group') {
        return;
      }
      void this.loadGroupUnavailability(
        group,
        format(this.gridStart(), 'yyyy-MM-dd'),
        format(this.gridEnd(), 'yyyy-MM-dd'),
      );
    });
  }

  async leaveGroup() {
    const group = this.group();
    const uid = this.currentUser()?.uid;
    if (!group || !uid) {
      return;
    }
    this.actionError.set('');
    this.leaving.set(true);
    try {
      await this.groupService.leaveGroup(group, uid);
      await this.store.reload();
      await this.router.navigate(['/groups']);
    } catch (error) {
      console.error('leaveGroup failed', error);
      this.actionError.set('Impossible de quitter le groupe.');
    } finally {
      this.leaving.set(false);
    }
  }

  setMode(mode: CalendarMode) {
    this.selectedMode.set(mode);
    this.selectedDate.set(null);
  }

  prevMonth() {
    this.currentMonth.update((d) => subMonths(d, 1));
    this.selectedDate.set(null);
  }

  nextMonth() {
    this.currentMonth.update((d) => addMonths(d, 1));
    this.selectedDate.set(null);
  }

  async onDayClick(dateStr: string) {
    if (this.mode() === 'group') {
      this.selectedDate.update((current) => (current === dateStr ? null : dateStr));
      return;
    }

    const uid = this.currentUser()?.uid;
    if (!uid) {
      return;
    }
    await this.unavailabilityService.toggle(this.groupId(), uid, dateStr);
    this.myUnavailableDates.update((dates) => {
      const next = new Set(dates);
      if (next.has(dateStr)) {
        next.delete(dateStr);
      } else {
        next.add(dateStr);
      }
      return next;
    });
  }

  private async loadGroupUnavailability(group: Group, start: string, end: string): Promise<void> {
    const request = ++this.loadRequest;
    this.groupLoading.set(true);
    try {
      const entries = await this.unavailabilityService.getForRange(group.id, start, end);
      // Ignore answers to an older request (e.g. the month changed meanwhile).
      if (request === this.loadRequest) {
        this.groupUnavailability.set(unavailableMembersByDay(entries, group.memberIds));
      }
    } catch (error) {
      console.error('loadGroupUnavailability failed', error);
    } finally {
      if (request === this.loadRequest) {
        this.groupLoading.set(false);
      }
    }
  }
}
