'use client';

import type { CategoryNode } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import { SelectSearch } from '@/components/ui/SelectSearch';
import { useToast } from '@/components/ui/Toast';
import { findPath, localized } from '@/lib/listings/categories';
import { useBuilder } from '../BuilderContext';

/**
 * The category as two type-ahead dropdowns (owner): the top level, then its subcategories
 * (disabled until a category is chosen). Side by side from `sm`, stacked on a phone. Changing it
 * clears the attributes in the same save (those of another category would be refused).
 */
export function CategoryPicker() {
  const t = useTranslations('builder.basics');
  const locale = useLocale();
  const toast = useToast();
  const { categories, draft, errorFor, readOnly } = useBuilder();
  const path = findPath(categories, draft.values.categoryId);
  const top = path[0];
  const hasChildren = !!top && top.children.length > 0;

  function choose(id: string) {
    if (id === draft.values.categoryId) return;
    const hadAttributes = Object.keys(draft.values.attributes).length > 0;
    draft.change({ categoryId: id, attributes: {} });
    if (hadAttributes) toast.show(t('attributesReset'));
  }

  const options = (nodes: CategoryNode[]) =>
    nodes.map((node) => ({ value: node.id, label: localized(node.names, locale) }));

  const common = {
    placeholder: t('selectPlaceholder'),
    emptyText: t('selectNothing'),
    clearLabel: t('selectClear'),
    disabled: readOnly,
  };

  return (
    <div className="grid gap-6 @md:grid-cols-2">
      <SelectSearch
        {...common}
        label={t('category')}
        options={options(categories)}
        value={top?.id ?? null}
        onChange={choose}
        error={hasChildren && path.length === 1 ? undefined : errorFor('categoryId')}
      />
      <SelectSearch
        {...common}
        label={t('subcategory')}
        options={top && hasChildren ? options(top.children) : []}
        value={path[1]?.id ?? null}
        onChange={choose}
        disabled={readOnly || !hasChildren}
        hint={top ? undefined : t('subcategoryFirst')}
        error={hasChildren ? errorFor('categoryId') : undefined}
      />
    </div>
  );
}
