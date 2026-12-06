import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Auth, user } from '@angular/fire/auth';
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
} from 'date-fns';
import { fr } from 'date-fns/locale';
import { UnavailabilityService } from '../core/services/unavailability.service';
import { GroupService } from '../core/services/group.service';
import { RouterLink } from '@angular/router';
import { PageHeaderComponent } from '../layout/page-header.component';

@Component({
  selector: 'app-home',
  imports: [PageHeaderComponent, RouterLink],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
  standalone: true,
})
export class HomeComponent {
  groupId = input.required<string>();
  groupName = signal('');
  private adminIds = signal<string[]>([]);

  private auth = inject(Auth);
  private unavailabilityService = inject(UnavailabilityService);
  private groupService = inject(GroupService);
  private currentUser = toSignal(user(this.auth), { initialValue: undefined });

  isAdmin = computed(() => {
    const uid = this.currentUser()?.uid;
    return !!uid && this.adminIds().includes(uid);
  });

  currentMonth = signal(new Date());
  monthLabel = computed(() => {
    const label = format(this.currentMonth(), 'MMMM yyyy', { locale: fr });
    return label.charAt(0).toUpperCase() + label.slice(1);
  });

  private unavailableDates = signal<Set<string>>(new Set());

  constructor() {
    effect(() => {
      const uid = this.currentUser()?.uid;
      const groupId = this.groupId();
      if (!uid) {
        return;
      }
      this.unavailabilityService
        .getUnavailableDatesForUser(groupId, uid)
        .then((dates) => this.unavailableDates.set(new Set(dates)));
    });

    effect(() => {
      const groupId = this.groupId();
      this.groupService.getGroup(groupId).then((group) => {
        this.groupName.set(group.name);
        this.adminIds.set(group.adminIds);
      });
    });
  }

  daysInGrid = computed(() => {
    const monthStart = startOfMonth(this.currentMonth());
    const monthEnd = endOfMonth(this.currentMonth());
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 }); // recule jusqu'au lundi
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 }); // avance jusqu'au dimanche
    const unavailableDates = this.unavailableDates();

    const days = [];
    let day = gridStart;
    while (day <= gridEnd) {
      const dateStr = format(day, 'yyyy-MM-dd');
      days.push({
        date: day,
        dateStr,
        dayNumber: format(day, 'd'),
        isCurrentMonth: isSameMonth(day, this.currentMonth()),
        isToday: isToday(day),
        isUnavailable: unavailableDates.has(dateStr),
      });
      day = addDays(day, 1);
    }
    return days;
  });

  prevMonth() {
    this.currentMonth.update((d) => subMonths(d, 1));
  }

  nextMonth() {
    this.currentMonth.update((d) => addMonths(d, 1));
  }

  async onDayClick(dateStr: string) {
    const uid = this.currentUser()?.uid;
    if (!uid) {
      return;
    }
    await this.unavailabilityService.toggle(this.groupId(), uid, dateStr);
    this.unavailableDates.update((dates) => {
      const next = new Set(dates);
      if (next.has(dateStr)) {
        next.delete(dateStr);
      } else {
        next.add(dateStr);
      }
      return next;
    });
  }
}
