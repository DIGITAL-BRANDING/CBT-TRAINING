/**
 * The panel's rules are enforced here, at the data layer, not by hiding form fields: a hand-crafted request
 * can send any field, so only the listed ones are ever written and secrets are never read out.
 */
export const SECRET_FIELDS = ['passwordHash', 'providerData', 'content', 'tokenHash'];

export const WRITABLE: Record<string, string[]> = {
  User: ['name', 'role'],
  Subject: ['name'],
  Topic: ['name'],
  Question: ['stem', 'explanation', 'status', 'difficulty', 'year', 'topic', 'imageUrl'],
  Option: ['label', 'text', 'isCorrect'],
  NewsPost: ['title', 'category', 'summary', 'body', 'sourceName', 'sourceUrl', 'published', 'publishedAt'],
  Book: ['title', 'author', 'description', 'category', 'priceKobo', 'published'],
  AssistService: ['title', 'description', 'priceKobo', 'active', 'sort'],
  TeacherAssessment: ['status', 'adminNote'],
};
const CREATABLE = ['NewsPost'];
const DELETABLE = ['NewsPost'];

export const onlyWritable = (model: string, params: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(params).filter(([key]) => (WRITABLE[model] || []).includes(key.split('.')[0])));

export function withoutSecretFilters(filter: any) {
  for (const key of Object.keys(filter?.filters || {})) if (SECRET_FIELDS.includes(key.split('.')[0])) delete filter.filters[key];
  return filter;
}

export function safeResource(Base: any) {
  return class SafeResource extends Base {
    prepareReturnValues(row: Record<string, unknown>) {
      const values = super.prepareReturnValues(row);
      for (const field of SECRET_FIELDS) delete values[field];
      return values;
    }
    count(filter: any) { return super.count(withoutSecretFilters(filter)); }
    find(filter: any, options: any = {}) {
      if (SECRET_FIELDS.includes(options.sort?.sortBy?.split('.')[0])) options = { ...options, sort: {} };
      return super.find(withoutSecretFilters(filter), options);
    }
    create(params: Record<string, unknown>) {
      if (!CREATABLE.includes(this.id())) throw new Error('Records of this type cannot be created here.');
      return super.create(onlyWritable(this.id(), params));
    }
    update(id: string, params: Record<string, unknown>) {
      return super.update(id, onlyWritable(this.id(), params));
    }
    delete(id: string) {
      if (!DELETABLE.includes(this.id())) throw new Error('Records of this type cannot be deleted here.');
      return super.delete(id);
    }
  };
}
