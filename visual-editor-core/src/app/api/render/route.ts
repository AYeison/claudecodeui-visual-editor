import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3201';

export async function POST(request: NextRequest) {
  const projectPath = request.nextUrl.searchParams.get('projectPath');
  const componentName = request.nextUrl.searchParams.get('component');

  if (!projectPath || !componentName) {
    return NextResponse.json({ error: 'projectPath y component requeridos' }, { status: 400 });
  }

  try {
    const body = await request.json();
    const props = body.props || {};
    const deviceFrame = body.deviceFrame || 'mobile';

    // Proxy al backend via RPC
    const response = await fetch(`${BACKEND_URL}/rpc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'render-' + Date.now(),
        method: 'preview_component',
        params: { projectPath, componentName, props, deviceFrame },
      }),
    });

    const data = await response.json();

    if (data.error) {
      // Fallback: generar HTML de error
      return new NextResponse(`
        <!DOCTYPE html>
        <html><body style="padding: 16px; color: red; font-family: system-ui;">
          Error: ${data.error.message}
        </body></html>
      `, { headers: { 'Content-Type': 'text/html' } });
    }

    // El backend debería retornar HTML directamente
    if (data.result?.html) {
      return new NextResponse(data.result.html, {
        headers: {
          'Content-Type': 'text/html',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
      });
    }

    // Si no hay HTML, generar placeholder
    return new NextResponse(`
      <!DOCTYPE html>
      <html><body style="padding: 16px; font-family: system-ui;">
        <p>Componente: ${componentName}</p>
        <p>Props: ${JSON.stringify(props, null, 2)}</p>
        <p style="color: #666;">Renderizado via backend RPC</p>
      </body></html>
    `, { headers: { 'Content-Type': 'text/html' } });
  } catch (error) {
    console.error('Error renderizando componente:', error);
    return new NextResponse(`
      <!DOCTYPE html>
      <html><body style="padding: 16px; color: red; font-family: system-ui;">
        Error renderizando componente: ${error instanceof Error ? error.message : String(error)}
      </body></html>
    `, { headers: { 'Content-Type': 'text/html' } });
  }
}