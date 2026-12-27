/**
 * Standardized UI primitives facade for O-Dirã.
 * Re-exports existing primitives from `src/shared/ui` without duplicating code
 * and exposes canonical names: Button, IconButton, Modal, Drawer, Input, Select,
 * Tabs, EmptyState, Toast.
 */
export {
  AccessibleTooltip,
  BaseModal as Modal,
  BaseModal,
  Button,
  EmptyState,
  IconButton,
  Input,
  InspectorAccordion,
  PageHeader,
  RangeSlider,
  SearchInput,
  SegmentedTabs as Tabs,
  SegmentedTabs,
  Select,
  SlideDrawer as Drawer,
  SlideDrawer,
  SurfaceCard,
  Textarea,
  UiBadge,
  type BaseModalProps as ModalProps,
  type ButtonProps,
  type EmptyStateProps,
  type IconButtonProps,
  type InputProps,
  type SelectProps,
  type UiTabItem,
} from '../../shared/ui';

export { Toast, type ToastProps, type ToastTone } from './Toast';
