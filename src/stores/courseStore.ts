import { create } from 'zustand';
import { coursesApi } from '../api/courses';
import { appStorage } from '../services/storage';
import { mapToCourses } from '../utils/courseMapper';
import type { Course } from '../types';
import {
  maybeNotifyBookmarkMilestone,
  resetBookmarkMilestoneIfNeeded,
} from '../services/notifications';

interface CourseState {
  courses: Course[];
  bookmarks: string[];
  enrolled: string[];
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  searchQuery: string;
  fetchCourses: () => Promise<void>;
  refreshCourses: () => Promise<void>;
  toggleBookmark: (courseId: string) => Promise<void>;
  enrollCourse: (courseId: string) => Promise<void>;
  setSearchQuery: (query: string) => void;
  hydrate: () => Promise<void>;
  isBookmarked: (courseId: string) => boolean;
  isEnrolled: (courseId: string) => boolean;
  getCourseById: (id: string) => Course | undefined;
}

export const useCourseStore = create<CourseState>((set, get) => ({
  courses: [],
  bookmarks: [],
  enrolled: [],
  isLoading: false,
  isRefreshing: false,
  error: null,
  searchQuery: '',

  async hydrate() {
    const [bookmarks, enrolled] = await Promise.all([
      appStorage.getBookmarks(),
      appStorage.getEnrolled(),
    ]);
    set({ bookmarks, enrolled });
  },

  async fetchCourses() {
    set({ isLoading: true, error: null });
    try {
      const [productsRes, instructorsRes] = await Promise.all([
        coursesApi.getProducts(1, 30),
        coursesApi.getInstructors(1, 30),
      ]);
      const courses = mapToCourses(productsRes.data, instructorsRes.data);
      set({ courses, isLoading: false });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to load courses';
      set({ error: message, isLoading: false });
    }
  },

  async refreshCourses() {
    set({ isRefreshing: true, error: null });
    try {
      const [productsRes, instructorsRes] = await Promise.all([
        coursesApi.getProducts(1, 30),
        coursesApi.getInstructors(1, 30),
      ]);
      const courses = mapToCourses(productsRes.data, instructorsRes.data);
      set({ courses, isRefreshing: false });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to refresh courses';
      set({ error: message, isRefreshing: false });
    }
  },

  async toggleBookmark(courseId) {
    const { bookmarks } = get();
    const previousCount = bookmarks.length;
    const isBookmarked = bookmarks.includes(courseId);
    const next = isBookmarked
      ? bookmarks.filter((id) => id !== courseId)
      : [...bookmarks, courseId];

    set({ bookmarks: next });

    const notificationTask = isBookmarked
      ? resetBookmarkMilestoneIfNeeded(next.length)
      : maybeNotifyBookmarkMilestone(previousCount, next.length);

    await Promise.all([appStorage.setBookmarks(next), notificationTask]);
  },

  async enrollCourse(courseId) {
    const { enrolled } = get();
    if (enrolled.includes(courseId)) return;
    const next = [...enrolled, courseId];
    await appStorage.setEnrolled(next);
    set({ enrolled: next });
  },

  setSearchQuery(query) {
    set({ searchQuery: query });
  },

  isBookmarked(courseId) {
    return get().bookmarks.includes(courseId);
  },

  isEnrolled(courseId) {
    return get().enrolled.includes(courseId);
  },

  getCourseById(id) {
    return get().courses.find((c) => c.id === id);
  },
}));
