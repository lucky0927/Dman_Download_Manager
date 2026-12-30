import React from 'react';
import {
  Film,
  Music,
  Image,
  FileText,
  Package,
  Gamepad2,
  Archive,
  Layers,
} from 'lucide-react';
import type { MediaCategory } from '../../types';

export const CATEGORY_ICONS: Record<MediaCategory, React.ElementType> = {
  videos: Film,
  audio: Music,
  images: Image,
  documents: FileText,
  software: Package,
  games: Gamepad2,
  archives: Archive,
  other: Layers,
};

export const CATEGORY_LABELS: Record<MediaCategory, string> = {
  videos: 'Videos',
  audio: 'Audio',
  images: 'Images',
  documents: 'Documents',
  software: 'Software',
  games: 'Games',
  archives: 'Archives',
  other: 'Other',
};
