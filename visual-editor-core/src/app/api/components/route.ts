import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3201';

export async function GET(request: NextRequest) {
  const projectPath = request.nextUrl.searchParams.get('projectPath');

  if (!projectPath) {
    return NextResponse.json({ error: 'projectPath requerido' }, { status: 400 });
  }

  try {
    // Proxy al backend via RPC
    const response = await fetch(`${BACKEND_URL}/rpc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'components-' + Date.now(),
        method: 'list_components',
        params: { projectPath },
      }),
    });

    const data = await response.json();

    if (data.error) {
      return NextResponse.json({ error: data.error.message }, { status: 500 });
    }

    return NextResponse.json({ components: data.result });
  } catch (error) {
    console.error('Error escaneando componentes:', error);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}