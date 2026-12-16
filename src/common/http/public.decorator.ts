import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * 标记无需登录即可访问的控制器或方法（根路由、探活、登录、静态资源）。
 * SessionGuard 通过 Reflector 读取该元数据后直接放行。
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
