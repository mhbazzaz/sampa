export interface INotificationProvider {
  supports(categoryName: string): boolean;
  getKey(): string;
  send(payload: any): Promise<any>;
}
