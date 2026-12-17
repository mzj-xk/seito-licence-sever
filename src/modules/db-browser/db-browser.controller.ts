import { Controller, Get, Param, Query } from '@nestjs/common';
import type { DbTablePage, DbTableSummary } from './db-browser.service.js';
import { DbBrowserService } from './db-browser.service.js';
import { ListTableRowsQueryDto } from './dto/list-table-rows-query.dto.js';

/** 调试用只读数据库浏览器（Web 顶栏「数据库」页） */
@Controller('db')
export class DbBrowserController {
  constructor(private readonly dbBrowser: DbBrowserService) {}

  /** 所有表：列定义 + 行数 */
  @Get('tables')
  listTables(): Promise<{ tables: DbTableSummary[] }> {
    return this.dbBrowser.listTables();
  }

  /** 单表数据：只读分页 */
  @Get('tables/:table/rows')
  listRows(
    @Param('table') table: string,
    @Query() query: ListTableRowsQueryDto,
  ): Promise<DbTablePage> {
    return this.dbBrowser.listRows(table, query.limit ?? 50, query.offset ?? 0);
  }
}
